# MYSTIC REALMS: AWAKENING

Browser-based 3D fantasy RPG prototype for Android Chrome.

## Run locally

Serve this folder from an HTTPS host (or localhost). Camera access requires HTTPS or localhost.

## Controls

- Allow camera access and place one hand clearly in view.
- Tap **Calibrate** with your hand in a comfortable neutral position.
- Move your hand left/right to strafe.
- Move your hand closer/farther to estimate forward/backward movement (palm-size depth proxy; not true depth sensing).
- Touch controls are available as fallback.

## Current prototype scope

This is an early playable foundation: first-person Three.js scene, basic forest/gateway environment, camera preview, MediaPipe hand landmarks, calibration, movement mapping, and touch fallback. NPCs, monsters, quests, spell gestures, and full progression are not implemented yet.

## Android notes

Use Chrome on Android, good lighting, keep the hand fully visible, and stabilize the phone. Performance and camera tracking must be tested on the target device before calling this production-ready.
