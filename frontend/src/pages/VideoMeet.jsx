import React, { useEffect, useRef, useState } from 'react'
import io from "socket.io-client";
import { Badge, IconButton, TextField } from '@mui/material';
import { Button } from '@mui/material';
import VideocamIcon from '@mui/icons-material/Videocam';
import VideocamOffIcon from '@mui/icons-material/VideocamOff'
import styles from "../styles/videoComponent.module.css";
import CallEndIcon from '@mui/icons-material/CallEnd'
import MicIcon from '@mui/icons-material/Mic'
import MicOffIcon from '@mui/icons-material/MicOff'
import ScreenShareIcon from '@mui/icons-material/ScreenShare';
import StopScreenShareIcon from '@mui/icons-material/StopScreenShare'
import ChatIcon from '@mui/icons-material/Chat'
import PeopleAltIcon from '@mui/icons-material/PeopleAlt';
import ParticipantTile from '../components/ParticipantTile.jsx';
import { getGalleryLayout } from '../utils/galleryLayout.js';
import server from '../enviornment';

const server_url = server;

var connections = {};

const peerConfigConnections = {
    "iceServers": [
        { "urls": "stun:stun.l.google.com:19302" }
    ]
}

const describeMediaError = (device, error) => error?.name === "NotReadableError"
    ? `${device} is busy in another app or browser tab. Close it and try again.`
    : `${device} unavailable. Check browser permissions and try again.`;

export default function VideoMeetComponent() {

    var socketRef = useRef();
    let socketIdRef = useRef();

    let localVideoref = useRef();
    const microphoneTrackRef = useRef(null);
    const cameraTrackRef = useRef(null);
    const displayTrackRef = useRef(null);
    const fallbackVideoTrackRef = useRef(null);
    const cameraRequestRef = useRef(null);
    const videoEnabledRef = useRef(false);
    const audioEnabledRef = useRef(false);
    const componentMountedRef = useRef(false);

    let [video, setVideo] = useState(true);
let [audio, setAudio] = useState(true);
    const [mediaError, setMediaError] = useState("");
    const [mediaReady, setMediaReady] = useState(false);
    const [cameraBusy, setCameraBusy] = useState(false);
    const [socketConnected, setSocketConnected] = useState(false);
    const [meetingSeconds, setMeetingSeconds] = useState(0);
    const [showParticipants, setShowParticipants] = useState(false);
    const [participantStatus, setParticipantStatus] = useState({});
    const getDisplayMediaSuccessRef = useRef(null);

    let [screen, setScreen] = useState(false);

    let [showModal, setModal] = useState(false);

    const screenAvailable = Boolean(globalThis.navigator?.mediaDevices?.getDisplayMedia);

    let [messages, setMessages] = useState([])

    let [message, setMessage] = useState("");

    let [newMessages, setNewMessages] = useState(0);

    let [askForUsername, setAskForUsername] = useState(true);

    let [username, setUsername] = useState("");

    const videoRef = useRef([])

    let [videos, setVideos] = useState([])
    const [localStream, setLocalStream] = useState(null);
    const [participantNames, setParticipantNames] = useState({});
    const [viewport, setViewport] = useState(() => ({
        width: typeof window === "undefined" ? 1280 : window.innerWidth,
        height: typeof window === "undefined" ? 720 : window.innerHeight
    }));
    const participants = [
        {
            id: "local",
            stream: localStream,
            name: username.trim() || "You",
            isLocal: true,
            videoEnabled: Boolean(displayTrackRef.current) || video,
            audioEnabled: audio
        },
        ...videos.map((participant) => ({
            id: participant.socketId,
            stream: participant.stream,
            name: participantNames[participant.socketId] || "Connecting...",
            videoEnabled: participantStatus[participant.socketId]?.videoEnabled ?? true,
            audioEnabled: participantStatus[participant.socketId]?.audioEnabled ?? true
        }))
    ];
    const galleryLayout = getGalleryLayout(participants.length, viewport.width - 44, viewport.height - 122);
    const meetingId = typeof window === "undefined" ? "" : window.location.pathname.split("/").filter(Boolean)[0] || "Meeting";

    const formatDuration = (seconds) => {
        const hours = Math.floor(seconds / 3600);
        const minutes = Math.floor((seconds % 3600) / 60);
        const remainingSeconds = seconds % 60;
        return hours > 0
            ? `${hours}:${String(minutes).padStart(2, "0")}:${String(remainingSeconds).padStart(2, "0")}`
            : `${String(minutes).padStart(2, "0")}:${String(remainingSeconds).padStart(2, "0")}`;
    };

    useEffect(() => {
        const updateViewport = () => setViewport({ width: window.innerWidth, height: window.innerHeight });
        window.addEventListener("resize", updateViewport);
        return () => window.removeEventListener("resize", updateViewport);
    }, []);

    useEffect(() => {
        if (askForUsername) return undefined;
        const startTime = Date.now();
        const timer = window.setInterval(() => {
            setMeetingSeconds(Math.floor((Date.now() - startTime) / 1000));
        }, 1000);
        return () => window.clearInterval(timer);
    }, [askForUsername]);

    useEffect(() => {
        componentMountedRef.current = true;
        return () => {
            componentMountedRef.current = false;
            socketRef.current?.disconnect();
            Object.entries(connections).forEach(([peerId, peer]) => {
                peer.close();
                delete connections[peerId];
            });
            const tracks = new Set([
                ...(window.localStream?.getTracks() || []),
                cameraTrackRef.current,
                microphoneTrackRef.current,
                displayTrackRef.current,
                fallbackVideoTrackRef.current
            ].filter(Boolean));
            tracks.forEach((track) => {
                track.onended = null;
                track.stop();
            });
            window.localStream = null;
        };
    }, []);

    const emitSignal = (toId, payload) => {
        socketRef.current?.emit('signal', toId, JSON.stringify({
            ...payload,
            username: username.trim(),
            videoEnabled: videoEnabledRef.current,
            audioEnabled: audioEnabledRef.current
        }));
    };

    const broadcastParticipantStatus = () => {
        Object.keys(connections).forEach((peerId) => {
            if (peerId !== socketIdRef.current) emitSignal(peerId, { participantState: true });
        });
    };

    const publishLocalStream = (stream) => {
        const previousStream = window.localStream;
        window.localStream = stream;
        setLocalStream(stream);
        if (localVideoref.current) localVideoref.current.srcObject = stream;

        for (const [peerId, peer] of Object.entries(connections)) {
            if (peerId === socketIdRef.current) continue;
            try {
                if (previousStream && peer.removeStream) peer.removeStream(previousStream);
                peer.addStream(stream);
                peer.createOffer().then((description) => peer.setLocalDescription(description))
                    .then(() => emitSignal(peerId, { sdp: peer.localDescription }))
                    .catch((error) => console.error("Unable to update meeting media:", error));
            } catch (error) {
                console.error("Unable to update meeting media:", error);
            }
        }
    };

    const buildLocalStream = (videoTrack = (displayTrackRef.current || cameraTrackRef.current)) => {
        if (!videoTrack && !fallbackVideoTrackRef.current) {
            fallbackVideoTrackRef.current = black();
        }
        const tracks = [videoTrack || fallbackVideoTrackRef.current];
        if (microphoneTrackRef.current?.readyState === "live") {
            tracks.push(microphoneTrackRef.current);
        }
        return new MediaStream(tracks);
    };

    let getMedia = async () => {
        // Join the meeting independently of camera/microphone permissions so chat
        // remains available when media access is denied or unavailable.
        connectToSocketServer();

        if (!navigator.mediaDevices?.getUserMedia) {
            setVideo(false);
            setAudio(false);
            setMediaReady(true);
            setMediaError("Camera and microphone access is not supported by this browser.");
            publishLocalStream(buildLocalStream());
            return;
        }

        const cameraRequest = navigator.mediaDevices.getUserMedia({ video: true });
        cameraRequestRef.current = cameraRequest;
        const microphoneRequest = navigator.mediaDevices.getUserMedia({ audio: true });
        const [cameraResult, microphoneResult] = await Promise.allSettled([cameraRequest, microphoneRequest]);
        if (cameraRequestRef.current === cameraRequest) cameraRequestRef.current = null;

        if (!componentMountedRef.current) {
            [cameraResult, microphoneResult].forEach((result) => {
                if (result.status === "fulfilled") {
                    result.value.getTracks().forEach((track) => track.stop());
                }
            });
            return;
        }

        cameraTrackRef.current = cameraResult.status === "fulfilled"
            ? cameraResult.value.getVideoTracks()[0] || null
            : null;
        microphoneTrackRef.current = microphoneResult.status === "fulfilled"
            ? microphoneResult.value.getAudioTracks()[0] || null
            : null;

        videoEnabledRef.current = Boolean(cameraTrackRef.current);
        audioEnabledRef.current = Boolean(microphoneTrackRef.current);

        setVideo(Boolean(cameraTrackRef.current));
        setAudio(Boolean(microphoneTrackRef.current));
        setMediaReady(true);

        const mediaErrors = [];
        if (!cameraTrackRef.current && cameraResult.status === "rejected") {
            mediaErrors.push(describeMediaError("Camera", cameraResult.reason));
            console.warn("Camera is unavailable:", cameraResult.reason);
        }
        if (!microphoneTrackRef.current && microphoneResult.status === "rejected") {
            mediaErrors.push(describeMediaError("Microphone", microphoneResult.reason));
            console.warn("Microphone is unavailable:", microphoneResult.reason);
        }
        setMediaError(mediaErrors.join(" "));

        if (cameraTrackRef.current) {
            cameraTrackRef.current.onended = () => {
                cameraTrackRef.current = null;
                videoEnabledRef.current = Boolean(displayTrackRef.current);
                setVideo(false);
                broadcastParticipantStatus();
                if (!displayTrackRef.current) publishLocalStream(buildLocalStream(null));
            };
        }
        if (microphoneTrackRef.current) {
            microphoneTrackRef.current.onended = () => {
                microphoneTrackRef.current = null;
                audioEnabledRef.current = false;
                setAudio(false);
                setMediaError("Microphone disconnected. Turn it on to reconnect.");
                broadcastParticipantStatus();
            };
        }

        publishLocalStream(buildLocalStream());
        broadcastParticipantStatus();
    };




    let getDislayMediaSuccess = (stream) => {
        const displayTrack = stream.getVideoTracks()[0];
        if (!displayTrack) {
            stream.getTracks().forEach((track) => track.stop());
            setScreen(false);
            return;
        }

        // Keep camera and microphone tracks alive while publishing the display.
        stream.getAudioTracks().forEach((track) => track.stop());
        displayTrackRef.current = displayTrack;
        videoEnabledRef.current = true;
        displayTrack.onended = () => {
            displayTrackRef.current = null;
            videoEnabledRef.current = Boolean(cameraTrackRef.current?.enabled);
            setScreen(false);
            publishLocalStream(buildLocalStream(cameraTrackRef.current));
            broadcastParticipantStatus();
        };
        publishLocalStream(buildLocalStream(displayTrack));
        broadcastParticipantStatus();
    };
    getDisplayMediaSuccessRef.current = getDislayMediaSuccess;
    let gotMessageFromServer = (fromId, message) => {
        var signal = JSON.parse(message)

        if (typeof signal.username === "string" && signal.username.trim()) {
            setParticipantNames((names) => ({ ...names, [fromId]: signal.username.trim() }));
        }
        setParticipantStatus((statuses) => ({
            ...statuses,
            [fromId]: {
                ...statuses[fromId],
                ...(typeof signal.videoEnabled === "boolean" ? { videoEnabled: signal.videoEnabled } : {}),
                ...(typeof signal.audioEnabled === "boolean" ? { audioEnabled: signal.audioEnabled } : {})
            }
        }));

        if (fromId !== socketIdRef.current) {
            if (signal.sdp) {
                connections[fromId].setRemoteDescription(new RTCSessionDescription(signal.sdp)).then(() => {
                    if (signal.sdp.type === 'offer') {
                        connections[fromId].createAnswer().then((description) => {
                            connections[fromId].setLocalDescription(description).then(() => {
                                emitSignal(fromId, { sdp: connections[fromId].localDescription })
                            }).catch(e => console.log(e))
                        }).catch(e => console.log(e))
                    }
                }).catch(e => console.log(e))
            }

            if (signal.ice) {
                connections[fromId].addIceCandidate(new RTCIceCandidate(signal.ice)).catch(e => console.log(e))
            }
        }
    }




    let connectToSocketServer = () => {
        if (socketRef.current) return;
        socketRef.current = io.connect(server_url, { secure: false })

        socketRef.current.on('signal', gotMessageFromServer)
        socketRef.current.on('disconnect', () => setSocketConnected(false));
        socketRef.current.on('connect_error', () => setSocketConnected(false));

        socketRef.current.on('connect', () => {
            const previousSocketId = socketIdRef.current;
            if (previousSocketId && previousSocketId !== socketRef.current.id) {
                Object.entries(connections).forEach(([peerId, peer]) => {
                    peer.close();
                    delete connections[peerId];
                });
                videoRef.current = [];
                setVideos([]);
                setParticipantNames({});
                setParticipantStatus({});
            }
            setSocketConnected(true);
            socketIdRef.current = socketRef.current.id

            socketRef.current.off('chat-message');
            socketRef.current.off('user-left');
            socketRef.current.off('user-joined');
            socketRef.current.on('chat-message', addMessage)

            socketRef.current.on('user-left', (id) => {
                const peer = connections[id];
                if (peer) {
                    peer.close();
                    delete connections[id];
                }
                setVideos((currentVideos) => {
                    const nextVideos = currentVideos.filter((participant) => participant.socketId !== id);
                    videoRef.current = nextVideos;
                    return nextVideos;
                });
                setParticipantNames((names) => {
                    const updatedNames = { ...names };
                    delete updatedNames[id];
                    return updatedNames;
                });
                setParticipantStatus((statuses) => {
                    const updatedStatuses = { ...statuses };
                    delete updatedStatuses[id];
                    return updatedStatuses;
                });
            })

            socketRef.current.on('user-joined', (id, clients) => {
                clients.forEach((socketListId) => {
                    if (socketListId === socketIdRef.current || connections[socketListId]) return;

                    connections[socketListId] = new RTCPeerConnection(peerConfigConnections)
                    // Wait for their ice candidate       
                    connections[socketListId].onicecandidate = function (event) {
                        if (event.candidate != null) {
                            emitSignal(socketListId, { ice: event.candidate })
                        }
                    }

                    // Wait for their video stream
                    connections[socketListId].onaddstream = (event) => {
                        console.log("BEFORE:", videoRef.current);
                        console.log("FINDING ID: ", socketListId);

                        let videoExists = videoRef.current.find(video => video.socketId === socketListId);

                        if (videoExists) {
                            console.log("FOUND EXISTING");

                            // Update the stream of the existing video
                            setVideos(videos => {
                                const updatedVideos = videos.map(video =>
                                    video.socketId === socketListId ? { ...video, stream: event.stream } : video
                                );
                                videoRef.current = updatedVideos;
                                return updatedVideos;
                            });
                        } else {
                            // Create a new video
                            console.log("CREATING NEW");
                            let newVideo = {
                                socketId: socketListId,
                                stream: event.stream,
                                autoplay: true,
                                playsinline: true
                            };

                            setVideos(videos => {
                                const updatedVideos = [...videos, newVideo];
                                videoRef.current = updatedVideos;
                                return updatedVideos;
                            });
                        }
                    };


                    // Add the local video stream
                    if (window.localStream !== undefined && window.localStream !== null) {
                        connections[socketListId].addStream(window.localStream)
                    } else {
                        let blackSilence = (...args) => new MediaStream([black(...args), silence()])
                        window.localStream = blackSilence()
                        setLocalStream(window.localStream)
                        connections[socketListId].addStream(window.localStream)
                    }
                })

                if (id === socketIdRef.current) {
                    for (let id2 in connections) {
                        if (id2 === socketIdRef.current) continue

                        try {
                            connections[id2].addStream(window.localStream)
                        } catch (e) {
                            console.error("Error adding stream:", e);
                         }

                        connections[id2].createOffer().then((description) => {
                            connections[id2].setLocalDescription(description)
                                .then(() => {
                                    emitSignal(id2, { sdp: connections[id2].localDescription })
                                })
                                .catch(e => console.log(e))
                        })
                    }
                }
            })

            socketRef.current.emit('join-call', window.location.href)
        })
    }

    let silence = () => {
        let ctx = new AudioContext()
        let oscillator = ctx.createOscillator()
        let dst = oscillator.connect(ctx.createMediaStreamDestination())
        oscillator.start()
        ctx.resume()
        return Object.assign(dst.stream.getAudioTracks()[0], { enabled: false })
    }
    let black = ({ width = 640, height = 480 } = {}) => {
        let canvas = Object.assign(document.createElement("canvas"), { width, height })
        canvas.getContext('2d').fillRect(0, 0, width, height)
        let stream = canvas.captureStream()
        return Object.assign(stream.getVideoTracks()[0], { enabled: false })
    }

let handleVideo = async () => {
    let videoTrack = cameraTrackRef.current;
    const newState = !video;

    if (!videoTrack || videoTrack.readyState === "ended") {
        if (cameraRequestRef.current) return;
        let cameraRequest;
        setCameraBusy(true);
        try {
            if (!navigator.mediaDevices?.getUserMedia) throw new Error("Camera access is not supported.");
            cameraRequest = navigator.mediaDevices.getUserMedia({ video: true });
            cameraRequestRef.current = cameraRequest;
            const cameraStream = await cameraRequest;
            if (!componentMountedRef.current) {
                cameraStream.getTracks().forEach((track) => track.stop());
                return;
            }
            videoTrack = cameraStream.getVideoTracks()[0];
            if (!videoTrack) throw new Error("No camera track was provided.");
            cameraTrackRef.current = videoTrack;
            videoTrack.onended = () => {
                cameraTrackRef.current = null;
                videoEnabledRef.current = Boolean(displayTrackRef.current);
                setVideo(false);
                setMediaError("Camera disconnected. Turn it on to reconnect.");
                if (!displayTrackRef.current) publishLocalStream(buildLocalStream(null));
                broadcastParticipantStatus();
            };
            setMediaError("");
            videoTrack.enabled = true;
            videoEnabledRef.current = true;
            setVideo(true);
            publishLocalStream(buildLocalStream());
            broadcastParticipantStatus();
            return;
        } catch (error) {
            if (!componentMountedRef.current) return;
            videoEnabledRef.current = Boolean(displayTrackRef.current);
            setVideo(false);
            setMediaError(describeMediaError("Camera", error));
            console.error("Unable to access camera:", error);
            return;
        } finally {
            if (cameraRequestRef.current === cameraRequest) cameraRequestRef.current = null;
            if (componentMountedRef.current) setCameraBusy(false);
        }
    }

    videoTrack.enabled = newState;
    videoEnabledRef.current = Boolean(displayTrackRef.current) || newState;
    setVideo(newState);
    setMediaError("");
    broadcastParticipantStatus();
};




let handleAudio = async () => {
    const newState = !audio;
    let microphoneTrack = microphoneTrackRef.current;
    let needsRepublish = false;

    if (!microphoneTrack || microphoneTrack.readyState === "ended") {
        try {
            if (!navigator.mediaDevices?.getUserMedia) {
                throw new Error("Microphone access is not supported by this browser.");
            }
            const microphoneStream = await navigator.mediaDevices.getUserMedia({ audio: true });
            if (!componentMountedRef.current) {
                microphoneStream.getTracks().forEach((track) => track.stop());
                return;
            }
            microphoneTrack = microphoneStream.getAudioTracks()[0];
            if (!microphoneTrack) throw new Error("No microphone track was provided.");

            microphoneTrackRef.current = microphoneTrack;
            microphoneTrack.enabled = newState;
            needsRepublish = true;
            audioEnabledRef.current = newState;
            microphoneTrack.onended = () => {
                microphoneTrackRef.current = null;
                audioEnabledRef.current = false;
                setAudio(false);
                setMediaError("Microphone disconnected. Turn it on to reconnect.");
                broadcastParticipantStatus();
            };
            setMediaError("");
        } catch (error) {
            if (!componentMountedRef.current) return;
            setAudio(false);
            setMediaError("Microphone unavailable. Allow microphone access in your browser settings and try again.");
            console.error("Unable to access microphone:", error);
            return;
        }
    }

    microphoneTrack.enabled = newState;
    audioEnabledRef.current = newState;
    setAudio(newState);
    setMediaError("");
    if (needsRepublish) publishLocalStream(buildLocalStream());
    broadcastParticipantStatus();
};



    useEffect(() => {
        if (!screen || !navigator.mediaDevices?.getDisplayMedia) return undefined;
        let requestCancelled = false;
        navigator.mediaDevices.getDisplayMedia({ video: true, audio: true })
            .then((stream) => {
                if (requestCancelled) {
                    stream.getTracks().forEach((track) => track.stop());
                    return;
                }
                getDisplayMediaSuccessRef.current?.(stream);
            })
            .catch((error) => {
                if (!requestCancelled) {
                    setScreen(false);
                    console.error("Unable to share screen:", error);
                }
            });
        return () => { requestCancelled = true; };
    }, [screen]);
    let handleScreen = () => {
        if (screen) {
            if (displayTrackRef.current) displayTrackRef.current.stop();
            else setScreen(false);
        } else {
            setScreen(true);
        }
    }

    let handleEndCall = () => {
        socketRef.current?.disconnect();
        Object.entries(connections).forEach(([peerId, peer]) => {
            peer.close();
            delete connections[peerId];
        });
        try {
            const tracks = new Set([
                ...(window.localStream?.getTracks() || []),
                cameraTrackRef.current,
                microphoneTrackRef.current,
                displayTrackRef.current,
                fallbackVideoTrackRef.current
            ].filter(Boolean));
            tracks.forEach((track) => {
                track.onended = null;
                track.stop();
            });
        } catch (e) {
            console.error("Error stopping tracks:", e);
         }
        window.location.href = "/"
    }

    const addMessage = (data, sender, socketIdSender) => {
        setMessages((prevMessages) => [
            ...prevMessages,
            { sender: sender, data: data }
        ]);
        if (socketIdSender !== socketIdRef.current) {
            setNewMessages((prevNewMessages) => prevNewMessages + 1);
        }
    };



    let sendMessage = () => {
        const trimmedMessage = message.trim();
        if (!trimmedMessage || !socketRef.current?.connected) return;

        socketRef.current.emit('chat-message', trimmedMessage, username)
        setMessage("");
    }

    
    let connect = () => {
        setAskForUsername(false);
        getMedia();
    }


    return (
        <div>
            {askForUsername===true?<div className={styles.lobbyContainer}>
                <div className={styles.lobbyPanel}>
                    <p>Connectify lobby</p>
                    <h2>Ready to join?</h2>
                    <div className={styles.lobbyForm}>
                        <TextField id="outlined-basic" label="Username" value={username} onChange={e => setUsername(e.target.value)} variant="outlined" />
                        <Button variant="contained" onClick={connect} >Connect</Button>
                    </div>


                    <div className={styles.lobbyPreview}>
                        <video ref={localVideoref} autoPlay muted></video>
                    </div>
                </div>

            </div>:<div className={styles.meetVideoContainer}>
                {mediaError && <div className={styles.mediaNotice} role="status">{mediaError}</div>}
                <header className={styles.meetingHeader}>
                    <div className={styles.meetingBrand}>
                        <span className={styles.brandMark}><VideocamIcon /></span>
                        <strong>Connectify</strong>
                    </div>
                    <div className={styles.meetingHeaderDivider} />
                    <div className={styles.headerMeetingId}>
                        <span>Meeting ID</span>
                        <strong title={meetingId}>{meetingId}</strong>
                    </div>
                    <div className={styles.headerDuration}>
                        <span className={styles.liveDot} />
                        {formatDuration(meetingSeconds)}
                    </div>
                    <div className={styles.headerParticipantCount}>
                        <PeopleAltIcon fontSize="small" />
                        <span>{participants.length} {participants.length === 1 ? "participant" : "participants"}</span>
                    </div>
                    <div className={`${styles.connectionStatus} ${socketConnected ? styles.connectionOnline : ""}`}>
                        <span />{socketConnected ? "Connected" : "Reconnecting"}
                    </div>
                </header>
                {showModal?<div className={styles.chatRoom}>
                    <div className={styles.chatContainer}>
                        <h1>ChatRoom</h1>

                        <div className={styles.chattingDisplay}>
                            
                            {messages.length>0?messages.map((item,index)=>{
                                const isCurrentUser = item.sender === username;
                                return (
                                    <div
                                        className={`${styles.messageRow} ${isCurrentUser ? styles.ownMessage : styles.otherMessage}`}
                                        key={index}
                                    >
                                        <p className={styles.messageSender}>{isCurrentUser ? "You" : item.sender}</p>
                                        <p className={styles.messageBubble}>{item.data}</p>

                                    </div>
                                )
                            }):<h1>No messages yet</h1>}
                            
                        </div>
                        <div className={styles.chattingArea}>

                            
                            <TextField value={message} onChange={e=>setMessage(e.target.value)} id="outlined-basic" label="Outlined" variant="outlined" />
                            <Button onClick={sendMessage} variant="contained">Send</Button>


                        </div>
                    </div>
                </div>:<></>}
                {showParticipants && (
                    <aside className={styles.participantsPanel} aria-label="Meeting participants">
                        <div className={styles.participantsPanelHeader}>
                            <strong>Participants</strong>
                            <span>{participants.length}</span>
                        </div>
                        <div className={styles.participantList}>
                            {participants.map((participant) => (
                                <div className={styles.participantListItem} key={participant.id}>
                                    <span className={styles.participantListAvatar}>{participant.name.trim().charAt(0).toUpperCase() || "?"}</span>
                                    <div className={styles.participantListName}>
                                        <strong>{participant.name}</strong>
                                        {participant.isLocal && <span>You</span>}
                                    </div>
                                    {participant.audioEnabled
                                        ? <MicIcon fontSize="small" />
                                        : <MicOffIcon className={styles.listMicMuted} fontSize="small" />}
                                </div>
                            ))}
                        </div>
                    </aside>
                )}
                <div className={styles.buttonContainers}>
                     <IconButton aria-label={audio ? "Mute microphone" : "Unmute microphone"} title={audio ? "Mute microphone" : "Unmute microphone"} onClick={handleAudio} disabled={!mediaReady} className={!audio ? styles.controlMuted : ""}>
                            {audio ? <MicIcon /> : <MicOffIcon />}
                        </IconButton>
                     <IconButton aria-label={video ? "Turn camera off" : "Turn camera on"} title={cameraBusy ? "Camera is starting" : video ? "Stop video" : "Start video"} onClick={handleVideo} disabled={!mediaReady || cameraBusy} className={!video ? styles.controlMuted : ""}>
                            {(video === true) ? <VideocamIcon /> : <VideocamOffIcon />}
                        </IconButton>
                       {screenAvailable === true ?
                            <IconButton aria-label={screen ? "Stop sharing screen" : "Share screen"} title={screen ? "Stop sharing screen" : "Share screen"} onClick={handleScreen} className={screen ? styles.controlActive : ""}>
                                {screen === true ? <StopScreenShareIcon /> : <ScreenShareIcon />}
                            </IconButton> : <></>}

                        <Badge badgeContent={newMessages} max={999} color="primary">
                            <IconButton aria-label={showModal ? "Close chat" : "Open chat"} title="Chat" onClick={() => { setShowParticipants(false); setModal(!showModal); setNewMessages(0); }}>
                                <ChatIcon />
                            </IconButton>
                        </Badge>
                        <IconButton
                            aria-label={showParticipants ? "Close participants" : "Show participants"}
                            title="Participants"
                            onClick={() => { setModal(false); setShowParticipants(!showParticipants); }}
                        >
                            <PeopleAltIcon />
                        </IconButton>
                        <IconButton aria-label="Leave meeting" title="Leave meeting" onClick={handleEndCall} className={styles.leaveButton}>
                            <CallEndIcon />
                        </IconButton>
                </div>
                <div
                    className={styles.participantStage}
                    style={{
                        gridTemplateColumns: `repeat(${galleryLayout.gridColumns}, minmax(0, 1fr))`,
                        gridTemplateRows: `repeat(${galleryLayout.rows}, minmax(${viewport.width <= 760 ? 170 : 0}px, 1fr))`
                    }}
                >
                    {participants.map((participant, index) => {
                        const lastRowCount = participants.length % galleryLayout.columns || galleryLayout.columns;
                        const isInLastRow = index >= participants.length - lastRowCount;
                        const span = isInLastRow
                            ? galleryLayout.gridColumns / lastRowCount
                            : galleryLayout.gridColumns / galleryLayout.columns;
                        return (
                            <ParticipantTile
                                key={participant.id}
                                stream={participant.stream}
                                name={participant.name}
                                isLocal={participant.isLocal}
                                videoEnabled={participant.videoEnabled}
                                audioEnabled={participant.audioEnabled}
                                style={{ gridColumn: `span ${span}` }}
                            />
                        );
                    })}
                </div>
            </div>}
        </div>
    )
}
