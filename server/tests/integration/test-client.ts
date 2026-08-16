#!/usr/bin/env bun
const ws = new WebSocket("ws://localhost:3000");

ws.onopen = () => {
    console.log("Connected to server");

    const playEvent = {
        type: "audio.play",
        payload: {
            channel: "music",
            source: {
                type: "file",
                ref: "http://localhost:3000/public/273437__magedu__cassette_deck_play_audio_cassette_02.mp3",
            },
            volume: 0.8,
            loop: true,
            effects: [],
            respectTimeScale: true,
        },
        metadata: {
            timestamp: Date.now(),
            source: "test-client",
        },
    };

    console.log("Sending play event:", playEvent);
    ws.send(JSON.stringify(playEvent));

    setTimeout(() => {
        const volumeEvent = {
            type: "audio.volume",
            payload: {
                channel: "music",
                volume: 0.5,
            },
            metadata: {
                timestamp: Date.now(),
                source: "test-client",
            },
        };

        console.log("Sending volume change event:", volumeEvent);
        ws.send(JSON.stringify(volumeEvent));
    }, 2000);

    setTimeout(() => {
        const pauseEvent = {
            type: "audio.pause",
            payload: {
                channel: "music",
            },
            metadata: {
                timestamp: Date.now(),
                source: "test-client",
            },
        };

        console.log("Sending pause event:", pauseEvent);
        ws.send(JSON.stringify(pauseEvent));
    }, 4000);

    setTimeout(() => {
        console.log("Disconnecting...");
        ws.close();
    }, 6000);
};

ws.onmessage = (event) => {
    console.log("Received:", event.data);
};

ws.onerror = (error) => {
    console.error("WebSocket error:", error);
};

ws.onclose = () => {
    console.log("Disconnected from server");
    process.exit(0);
};
