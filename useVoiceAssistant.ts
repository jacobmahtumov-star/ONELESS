import { useCallback, useEffect, useRef, useState } from "react";
import { synthesizeVoiceWav, transcribeAudioBlob } from "../lib/aiClient";
import type { VoicePreferences } from "../types";

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

function cleanSpeechText(raw: string): string {
  return raw
    .replace(/```[\s\S]*?```/g, " Code block omitted. ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/[#*_~>]/g, " ")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

export function useVoiceAssistant(params: {
  locale: string;
  preferences: VoicePreferences;
  onTranscriptCommit?: (text: string) => void;
}) {
  const { locale, preferences, onTranscriptCommit } = params;

  const [listening, setListening] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [interimText, setInterimText] = useState("");
  const [micMode, setMicMode] = useState<"browser" | "cloud" | null>(null);
  const [micError, setMicError] = useState<string | null>(null);

  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [speechState, setSpeechState] = useState<"idle" | "loading" | "playing" | "paused">("idle");
  const [ttsError, setTtsError] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const finalBufferRef = useRef("");
  const cancelMicRef = useRef(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const ttsAbortRef = useRef(false);
  const onCommitRef = useRef(onTranscriptCommit);
  onCommitRef.current = onTranscriptCommit;

  const releaseMediaStream = useCallback(() => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
  }, []);

  const stopSpeaking = useCallback(() => {
    ttsAbortRef.current = true;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.src = "";
      audioRef.current = null;
    }
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setSpeakingId(null);
    setSpeechState("idle");
  }, []);

  const stopListening = useCallback((cancel = false) => {
    cancelMicRef.current = cancel;
    if (recognitionRef.current) {
      try {
        if (cancel) {
          recognitionRef.current.abort();
        } else {
          recognitionRef.current.stop();
        }
      } catch {
        // Ignore stop errors
      }
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        releaseMediaStream();
      }
    } else if (cancel) {
      releaseMediaStream();
      setListening(false);
      setInterimText("");
      setMicMode(null);
    }
  }, [releaseMediaStream]);

  useEffect(() => {
    return () => {
      cancelMicRef.current = true;
      try {
        recognitionRef.current?.abort();
      } catch {
        // Ignore
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // Ignore
        }
      }
      releaseMediaStream();
      stopSpeaking();
    };
  }, [releaseMediaStream, stopSpeaking]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = preferences.speechRate;
    }
  }, [preferences.speechRate]);

  const startCloudRecorder = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      throw new Error("Microphone recording is not supported in this browser.");
    }
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    mediaStreamRef.current = stream;

    const preferredTypes = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"];
    const mimeType = preferredTypes.find((t) => MediaRecorder.isTypeSupported(t)) || "";
    const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);

    chunksRef.current = [];
    mediaRecorderRef.current = recorder;
    cancelMicRef.current = false;
    setMicMode("cloud");
    setListening(true);
    setInterimText("");

    recorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) {
        chunksRef.current.push(event.data);
      }
    };

    recorder.onstop = async () => {
      releaseMediaStream();
      setListening(false);
      setMicMode(null);
      mediaRecorderRef.current = null;

      if (cancelMicRef.current || chunksRef.current.length === 0) {
        chunksRef.current = [];
        return;
      }

      const actualMime = recorder.mimeType || mimeType || "audio/webm";
      const blob = new Blob(chunksRef.current, { type: actualMime });
      chunksRef.current = [];

      if (blob.size < 400) return;

      setTranscribing(true);
      try {
        const base64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onloadend = () => {
            const result = String(reader.result || "");
            const comma = result.indexOf(",");
            resolve(comma >= 0 ? result.slice(comma + 1) : result);
          };
          reader.onerror = () => reject(new Error("Could not read recorded audio."));
          reader.readAsDataURL(blob);
        });

        const text = await transcribeAudioBlob({
          audioBase64: base64,
          mimeType: actualMime.split(";")[0],
          language: locale,
        });
        if (text.trim()) {
          onCommitRef.current?.(text.trim());
        } else {
          setMicError("No clear speech detected. Please try again.");
        }
      } catch (err: unknown) {
        setMicError(err instanceof Error ? err.message : "Voice transcription failed.");
      } finally {
        setTranscribing(false);
      }
    };

    recorder.start();
  }, [locale, releaseMediaStream]);

  const startListening = useCallback(async () => {
    setMicError(null);
    if (listening) {
      stopListening(false);
      return;
    }

    // Interrupt active speech playback when user taps mic
    if (speechState !== "idle") {
      stopSpeaking();
    }

    const SpeechCtor = getSpeechRecognitionCtor();
    if (SpeechCtor) {
      try {
        const recognition = new SpeechCtor();
        recognition.lang = locale;
        recognition.interimResults = true;
        recognition.continuous = false;
        recognition.maxAlternatives = 1;

        finalBufferRef.current = "";
        cancelMicRef.current = false;
        recognitionRef.current = recognition;
        setMicMode("browser");
        setListening(true);
        setInterimText("");

        recognition.onresult = (event) => {
          let interim = "";
          let finals = "";
          for (let i = event.resultIndex; i < event.results.length; i++) {
            const res = event.results[i];
            const transcript = res[0]?.transcript ?? "";
            if (res.isFinal) {
              finals += transcript;
            } else {
              interim += transcript;
            }
          }
          if (finals) {
            finalBufferRef.current = `${finalBufferRef.current} ${finals}`.trim();
          }
          setInterimText(interim.trim());
        };

        recognition.onerror = (event) => {
          if (event.error === "aborted") return;
          if (event.error === "not-allowed" || event.error === "service-not-allowed") {
            setMicError("Microphone permission denied. Allow mic access in browser settings.");
            setListening(false);
            setMicMode(null);
            return;
          }
          // Fall back seamlessly to MediaRecorder + ONELESS audio transcription if browser engine fails
          if (event.error === "network" || event.error === "language-not-supported" || event.error === "audio-capture") {
            try {
              recognition.abort();
            } catch {
              // Ignore
            }
            recognitionRef.current = null;
            void startCloudRecorder().catch((err: unknown) => {
              setMicError(err instanceof Error ? err.message : "Microphone unavailable.");
              setListening(false);
              setMicMode(null);
            });
          } else {
            setMicError(`Speech recognition error (${event.error}).`);
            setListening(false);
            setMicMode(null);
          }
        };

        recognition.onend = () => {
          recognitionRef.current = null;
          setListening(false);
          setMicMode(null);
          setInterimText("");
          if (!cancelMicRef.current && finalBufferRef.current.trim()) {
            onCommitRef.current?.(finalBufferRef.current.trim());
          }
          finalBufferRef.current = "";
        };

        recognition.start();
        return;
      } catch {
        recognitionRef.current = null;
      }
    }

    try {
      await startCloudRecorder();
    } catch (err: unknown) {
      setMicError(err instanceof Error ? err.message : "Microphone unavailable on this device.");
      setListening(false);
      setMicMode(null);
    }
  }, [listening, locale, speechState, startCloudRecorder, stopListening, stopSpeaking]);

  const speakWithBrowserFallback = useCallback(
    (id: string, cleanedText: string) => {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        setTtsError("Speech playback is not supported in this browser.");
        setSpeakingId(null);
        setSpeechState("idle");
        return;
      }
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(cleanedText);
      utterance.lang = locale;
      utterance.rate = preferences.speechRate;
      utterance.onstart = () => {
        setSpeakingId(id);
        setSpeechState("playing");
      };
      utterance.onend = () => {
        setSpeakingId(null);
        setSpeechState("idle");
      };
      utterance.onerror = () => {
        setSpeakingId(null);
        setSpeechState("idle");
      };
      setSpeakingId(id);
      setSpeechState("playing");
      window.speechSynthesis.speak(utterance);
    },
    [locale, preferences.speechRate]
  );

  const speakMessage = useCallback(
    async (id: string, rawText: string) => {
      setTtsError(null);
      if (speakingId === id && speechState === "playing") {
        stopSpeaking();
        return;
      }

      stopSpeaking();
      const cleaned = cleanSpeechText(rawText).slice(0, 2400);
      if (!cleaned) return;

      ttsAbortRef.current = false;
      setSpeakingId(id);

      if (!preferences.useCloudTts) {
        speakWithBrowserFallback(id, cleaned);
        return;
      }

      setSpeechState("loading");
      try {
        const { audioBase64, mimeType } = await synthesizeVoiceWav({
          text: cleaned,
          voiceName: preferences.voiceName,
        });
        if (ttsAbortRef.current) return;

        const binary = atob(audioBase64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) {
          bytes[i] = binary.charCodeAt(i);
        }
        const blob = new Blob([bytes], { type: mimeType || "audio/wav" });
        const url = URL.createObjectURL(blob);
        audioUrlRef.current = url;

        const audio = new Audio(url);
        audio.playbackRate = preferences.speechRate;
        audioRef.current = audio;

        audio.onended = () => {
          stopSpeaking();
        };
        audio.onerror = () => {
          stopSpeaking();
          speakWithBrowserFallback(id, cleaned);
        };

        await audio.play();
        if (!ttsAbortRef.current) {
          setSpeechState("playing");
        }
      } catch {
        if (!ttsAbortRef.current) {
          speakWithBrowserFallback(id, cleaned);
        }
      }
    },
    [
      preferences.speechRate,
      preferences.useCloudTts,
      preferences.voiceName,
      speakWithBrowserFallback,
      speakingId,
      speechState,
      stopSpeaking,
    ]
  );

  const togglePauseSpeech = useCallback(() => {
    if (audioRef.current) {
      if (audioRef.current.paused) {
        void audioRef.current.play();
        setSpeechState("playing");
      } else {
        audioRef.current.pause();
        setSpeechState("paused");
      }
      return;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      if (window.speechSynthesis.paused) {
        window.speechSynthesis.resume();
        setSpeechState("playing");
      } else if (window.speechSynthesis.speaking) {
        window.speechSynthesis.pause();
        setSpeechState("paused");
      }
    }
  }, []);

  return {
    listening,
    transcribing,
    interimText,
    micMode,
    micError,
    clearMicError: () => setMicError(null),
    startListening,
    stopListening,
    speakingId,
    speechState,
    ttsError,
    speakMessage,
    togglePauseSpeech,
    stopSpeaking,
  };
}
