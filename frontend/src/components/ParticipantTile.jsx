import { useEffect, useRef, useState } from "react";
import MicIcon from "@mui/icons-material/Mic";
import MicOffIcon from "@mui/icons-material/MicOff";
import styles from "../styles/videoComponent.module.css";

export default function ParticipantTile({
    stream,
    name,
    isLocal = false,
    videoEnabled = true,
    audioEnabled = true,
    style
}) {
    const videoRef = useRef(null);
    const [isSpeaking, setIsSpeaking] = useState(false);
    const initials = name.trim().slice(0, 1).toUpperCase() || "?";
    const canSpeak = audioEnabled && Boolean(stream?.getAudioTracks().some((track) => track.readyState === "live"));

    useEffect(() => {
        if (videoRef.current && stream && videoRef.current.srcObject !== stream) {
            videoRef.current.srcObject = stream;
        }
    }, [stream]);

    useEffect(() => {
        const audioTracks = stream?.getAudioTracks().filter((track) => track.readyState === "live") || [];
        if (!audioEnabled || audioTracks.length === 0) {
            return undefined;
        }

        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (!AudioContextClass) return undefined;

        let audioContext;
        let animationFrame;
        let source;
        let analyser;
        let silentGain;
        let active = true;
        let speakingUntil = 0;
        let previousSpeaking = false;
        const samples = new Uint8Array(512);

        try {
            audioContext = new AudioContextClass();
            source = audioContext.createMediaStreamSource(stream);
            analyser = audioContext.createAnalyser();
            analyser.fftSize = 512;
            source.connect(analyser);
            silentGain = audioContext.createGain();
            silentGain.gain.value = 0;
            analyser.connect(silentGain);
            silentGain.connect(audioContext.destination);
        } catch {
            audioContext?.close();
            return undefined;
        }

        const sampleAudio = () => {
            if (!active) return;
            analyser.getByteTimeDomainData(samples);
            let sum = 0;
            for (const sample of samples) {
                const normalized = (sample - 128) / 128;
                sum += normalized * normalized;
            }
            const volume = Math.sqrt(sum / samples.length);
            const now = performance.now();
            if (volume > 0.045) speakingUntil = now + 220;
            const speaking = now < speakingUntil;
            if (speaking !== previousSpeaking) {
                previousSpeaking = speaking;
                setIsSpeaking(speaking);
            }
            animationFrame = requestAnimationFrame(sampleAudio);
        };

        audioContext.resume().then(sampleAudio).catch(() => {});

        return () => {
            active = false;
            cancelAnimationFrame(animationFrame);
            source?.disconnect();
            analyser?.disconnect();
            silentGain?.disconnect();
            audioContext?.close();
        };
    }, [stream, audioEnabled]);

    return (
        <article style={style} className={`${styles.participantTile} ${isSpeaking && canSpeak ? styles.speakingTile : ""}`}>
            <video
                ref={videoRef}
                className={`${styles.participantVideo} ${videoEnabled ? "" : styles.participantVideoHidden}`}
                autoPlay
                playsInline
                muted={isLocal}
            />
            {!videoEnabled && (
                <div className={styles.cameraOffPlaceholder}>
                    <div className={styles.participantAvatar}>{initials}</div>
                    <span>Camera off</span>
                </div>
            )}
            <div className={styles.participantName}>
                {isLocal && <span className={styles.localIndicator}>You</span>}
                <span className={styles.participantNameText}>{name}</span>
            </div>
            <div
                className={`${styles.microphoneIndicator} ${audioEnabled ? "" : styles.microphoneMuted}`}
                title={audioEnabled ? "Microphone on" : "Microphone muted"}
                aria-label={audioEnabled ? "Microphone on" : "Microphone muted"}
            >
                {audioEnabled ? <MicIcon fontSize="small" /> : <MicOffIcon fontSize="small" />}
            </div>
        </article>
    );
}
