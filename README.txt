ULTRON - your desktop AI assistant
==================================

START
  Double-click  Start-Ultron.bat  (in this folder).

FREE BRAIN (Google Gemini) - default
  1. Go to  https://aistudio.google.com/apikey  and sign in with a Google account.
  2. Click "Create API key" and copy it (starts with AIza).
  3. In Ultron: SETTINGS -> Brain: "Google Gemini (FREE)" -> paste the key -> SAVE.
  Free tier has daily limits, and Google may use free-tier chats to improve its products.

GEMINI DOES NOT WORK IN YOUR COUNTRY? (for example Russia)
  Google does not offer the Gemini API everywhere. Two ways out, both in SETTINGS:
  A) Proxy / VPN port: if you have a VPN app (v2rayN, Hiddify, Clash...), copy its local
     address and port, like http://127.0.0.1:10809 or socks5://127.0.0.1:10808, into
     "Proxy / VPN port" and SAVE. Only Ultron's own requests go through it.
  B) Brain = "OpenRouter free models": sign up at openrouter.ai/keys, click "Create API Key",
     paste the key (starts with sk-or-) and SAVE. No Google, no VPN needed. Free models have a
     daily limit and are weaker than Gemini; Ultron picks a free model by itself.

PAID BRAIN (Anthropic Claude) - strongest, optional
  1. Go to  https://console.anthropic.com  and sign up / log in.
  2. Open "Billing" and add a little credit (the key does not work with $0).
  3. Open "API Keys" -> "Create Key" -> copy the key (it starts with sk-ant-).
  4. In Ultron: SETTINGS -> Brain: "Anthropic Claude" -> paste the key -> SAVE.
  The key stays only on this PC, in the hidden file ".env" in this folder. Never share it.

HOW TO USE
  - Type a command and press Enter, or
  - HOLD the "HOLD TO SPEAK" button (or hold the F2 key), talk, then let go.
  Examples:
    open Chrome
    open youtube.com
    find my files named invoice
    what is in my Downloads folder?
    make a new Python project called Snake
  Risky things (creating/overwriting files, deleting, running commands) show a
  yellow APPROVAL card. Nothing happens until you click ALLOW.
  Deleted things go to the Recycle Bin.
  New projects go to:  Desktop\Ultron Projects   (button PROJECTS opens it)

ALWAYS LISTEN (wake word)
  Click "ALWAYS LISTEN" (left side) so it shows ON. Now just say:
    "Ultron, open YouTube"   /   "Альтрон, открой блокнот"
  Or say only "Ultron" - he answers "Yes?" / "Слушаю." - then say the command.
  Set "Microphone language" in SETTINGS to the language you speak.
  Ultron does not listen while he is talking. Click the button again to turn it OFF.

FILES
  Click the paperclip, or drag files into the window. Pictures, PDFs, text and code
  files are read by Ultron. Then type or say what to do with them.

MORE THINGS HE CAN DO
  "play Imagine Dragons on YouTube", "volume up", "pause the music", "next song"
  "remind me in 20 minutes to drink water", "remind me at 18:30 to call mom"
  "what's on my screen?" (he looks at your screen)
  "remember that my name is ..."  (he keeps it for the next times)
  "close Chrome" (asks for approval first)
  "click the Start button", "fill in this form", "type my text into Word": he looks at the
  screen and uses the mouse and keyboard himself (asks ALLOW once per task).
  TO STOP HIM: move your mouse into the TOP-LEFT corner of the screen.
  He can NOT play fast video games for you (he sees the screen once per step).

BUTTONS
  NEW       - forget the conversation and start fresh
  ■ (stop)  - stop Ultron talking or working
  SETTINGS  - API key, voice, robot effect, microphone language, thinking depth

GOOD TO KNOW
  - The voice runs on this PC (offline) plus a robot effect.
    Without internet a built-in Windows voice is used instead.
  - Speech recognition runs on your PC. The first time it downloads a ~140 MB model.
  - Each message costs a small amount of API credit (roughly 1-3 cents for a simple
    command; building a project costs more). "Thinking depth: Fast" is cheaper.
  - Problems? Look at the file ultron.log in this folder.

SPEED
  SETTINGS -> "Thinking depth": Fast (recommended) answers in about 2-3 seconds.
  "Deep" is smarter but slower (10-30 seconds), use it for big projects.
  SETTINGS -> "Voice engine": "Fast offline" speaks almost instantly and works without
  internet. "Online Microsoft" sounds a bit different but is slower.
  If Google is overloaded, Ultron switches to another free Gemini model by himself.

PHONE (Telegram, free)
  1. Install Telegram on the phone. Open @BotFather, send /newbot, choose a name and a
     username ending in "bot". BotFather gives you a token like 123456789:AAH...
  2. Ultron -> SETTINGS -> Phone: paste the token, SAVE.
  3. Open YOUR new bot in Telegram and send it the 6-digit code shown in SETTINGS.
     From now on the bot obeys only your Telegram. Others are ignored.
  4. Tick "Start Ultron with Windows", so he is ready whenever the PC is on.
  On the phone: write any command, or /screen /status /off /restart /sleep /lock /cancel /stop.
  /protect = "Protection Protocol" demo: Ultron's window shows a full-screen status screen and the
  phone gets a one-time code (also ✅/❌ buttons). Typing the code on the PC turns it off. 3 wrong codes
  lock only Ultron (it stops taking commands on the PC) until you send /unlock. The PC is never shut
  down or locked, and the window still closes normally (Esc leaves full screen, Alt+F4 closes).
  Risky actions show ALLOW / DENY buttons on the phone.
  Ultron writes to the phone: when the PC turns on, reminders, and problems
  (disk almost full, memory full, processor at 100% for 5+ minutes).
  Real phone CALLS and SMS are not free (they need a paid service like Twilio),
  so Ultron uses Telegram messages instead - turn on sound for the bot chat.

TURN THE PC ON FROM THE PHONE (Wake-on-LAN, needs a one-time setup)
  A switched-off PC cannot run Ultron, so this is done by the network card:
  1. BIOS/UEFI (press Del or F2 while the PC starts): enable "Wake on LAN" /
     "Power On By PCI-E" and disable "ErP / EuP".
  2. Windows: Device Manager -> Network adapters -> Realtek PCIe GbE -> Properties ->
     Power Management: tick "Allow this device to wake the computer" and
     "Only allow a magic packet". Advanced tab: "Wake on Magic Packet" = Enabled.
  3. Control Panel -> Power Options -> "Choose what the power buttons do" ->
     untick "Turn on fast startup".
  4. Phone app "Wake On Lan" (free), on the SAME Wi-Fi as the PC.
     The app asks for your PC's MAC address: in PowerShell run  getmac  (the Ethernet line).
  From outside the home it works only if your router supports Wake-on-LAN in its app.

INSTALL ON ANOTHER PC
  Download the project (GitHub: Code -> Download ZIP), unzip it, double-click
  Start-Ultron.bat. The first start installs everything by itself (5-15 min, needs
  internet): Python 3.12, Microsoft Visual C++ runtime and WebView2 if they are
  missing, Ultron's packages, voices and speech model. Windows may ask once for
  permission (Visual C++ runtime): click Yes.

UNINSTALL
  SETTINGS -> UNINSTALL, or double-click Uninstall-Ultron.bat.
  It stops Ultron and deletes everything it put on the PC: the Ultron folder (packages,
  voices, models, settings, keys, memory), autostart, temp files, and Python if Ultron
  installed it. Python that was there before, WebView2 and Visual C++ runtime stay,
  because other programs use them.

==================================================================
 IPHONE / ANDROID LINK + HAND CONTROL WITH THE PHONE CAMERA
==================================================================
1. Phone and PC on the same Wi-Fi. In Ultron click "📱 LINK".
2. Point the iPhone Camera at the QR code and tap the link.
3. Safari says "This connection is not private" (the PC made its own
   certificate): tap Show Details -> visit this website.
4. If Windows asks about the firewall: click Allow (Private networks).
5. On the phone: CHAT = give orders, SCREEN = see the PC,
   HANDS = START CAMERA, then:
   * MOUSE: your hand moves the PC mouse. Pinch thumb + index = hold
     the left button (drag / rotate 3D models in any 3D program),
     pinch thumb + middle = right button. Hand away = let go.
   * 3D HOLOGRAM: click "⬡ 3D" in Ultron. Pinch an object to grab it,
     turn your hand to rotate it, pinch with both hands to resize.
"↻ NEW CODE" makes the old QR code stop working.

GAMES: Ultron now plays with fast key combos (game_actions), keeps
movement keys held while he thinks and turns the camera in 3D games.
A red frame shows while he controls the mouse/keyboard. Stop him any
time: move the mouse into the TOP-LEFT corner of the screen.

CHEMISTRY LAB ("⚗ LAB"): pick substances from the shelf (click, drag,
or pinch with your hand through the phone: HANDS -> 3D / LAB), drop
them into the flask, use 🔥 HEAT and ⚡ SPARK. 29 textbook reactions:
fizzing, fire, colour changes, precipitates, foam and explosions; the
products can react further. "✨ ASK ULTRON" explains the reaction.

HAND MOUSE (phone HANDS -> MOUSE): the cursor follows your palm and
stays still while you pinch. Quick pinch = click, two = double click,
hold = drag, thumb + middle = right click, index + middle finger up
and move up/down = scroll.

==================================================================
 ✦ HUB (F1) - EVERYTHING IN ONE MENU
==================================================================
 🌌 WORLDS   55 interactive 3D worlds: solar system, Earth, black hole,
             galaxy, DNA, atoms, molecules (H2O, CO2, C60 ...), 4D cube,
             fractals, pendulums, magnetic field, volcano, city, ocean...
             Mouse: drag / wheel / arrow keys. Hand (phone -> HANDS -> 3D / LAB):
             pinch + move = rotate, two hands = zoom, open hand swipe = next world.
             Or just ask: "покажи чёрную дыру".
 ⚗ LAB       40 substances, 45 reactions, 20 quests (progress is saved).
 📊 SYSTEM   live CPU / GPU / VRAM / RAM / disk / network / processes.
 ⏱ FOCUS     focus timer, Ultron announces the end and a break.
 ❓ QUIZ      40 science questions, best score saved.
 ☀ BRIEFING  time, weather, today's reminders, PC state - spoken. Runs once
             a day on start. Optional "city" in settings.json for the weather.
 🎨 THEMES   8 colour themes ("сделай как Джарвис" = blue).
 ✋ GESTURES  phone -> HANDS -> GESTURES:  👍 allow · ✊ stop · ✌️ 3D worlds ·
             ☝️ play/pause · 🤙 next track · 🤘 lab · 🖐 close windows.
 🔊 SOUNDS   synthesised sound effects (toggle in HUB).
