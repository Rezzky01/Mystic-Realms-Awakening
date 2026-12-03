# MYSTIC REALMS: AWAKENING

A self-contained, mobile-first 3D fantasy action RPG prototype using raw WebGL. No remote game libraries, camera access, or external assets are required.

## Run
Open `index.html` from a static web server or the Patch game window. WebGL must be enabled.

## Controls
- Android touch: left virtual joystick moves, drag across the world to turn, CAST launches a magic bolt, DASH evades.
- Keyboard: WASD moves, mouse turns and casts, Space dashes, Esc pauses.
- Standard gamepad: left stick moves, right stick turns, bottom face button casts, right face button dashes, Start pauses.

## Objective
Defeat five Corrupted Wraiths. Each defeated enemy grants 10 essence. Avoid touching enemies because they damage the player.

## Platform note
Patch browser games cannot access the device camera or microphone. Gesture-based spell casting through camera tracking is therefore not available in this build; touch, keyboard, and gamepad controls are used instead.

## Status
Early playable prototype. Visuals are procedural low-poly WebGL geometry. Test on the target Android device and a controller before treating it as production-ready.
