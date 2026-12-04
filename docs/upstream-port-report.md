# Upstream port report (OpenWhispr v1.10.0 to v1.12.2)

Branch: chore/upstream-1.12.2 (worktree D:/workspace/void-upstream)

## Expected vs actual

| Expected change | Result | Upstream commit(s) |
|---|---|---|
| Windows startup with Smart App Control (sign native modules) | skipped 1 | 9a5aca88d |
| Linux pidfd leak (AT-SPI helpers) | skipped 1 | 570ebd9a3 |
| ElevenLabs Scribe v2/v3 realtime + fixes | skipped 5 | 6240d3616, ee68dd1fc, e07b77382, 7500c6a70, 8663a7fdc |
| Notes: subfolders | skipped 1 | 62546b70a |
| Mute mic during note recording | skipped 1 | 02e8a4766 |
| Meeting transcript quality (row sizing, wrong-script fragments) | skipped 2 | 3c9ee2cdc, 4cb0866ff |
| Meeting title from calendar event | skipped 1 | 598215972 |
| Local audit log of meeting recordings | skipped 1 | 0fd6ddf79 |
| BYOK Deepgram/AssemblyAI streaming repair | skipped 1 | 9789e4664 |
| Echo-cancellation toggle for meetings | applied 1 | b6442f854 |

## Applied (17)
- 65aa74eed fix(meetings): remove the post-meeting notification (#2192)
- f0b6adce6 chore(meetings): remove the auto-end restart card pipeline (#2197)
- 67dd247f2 fix(notes): prevent blank summaries for non-substantive recordings (#2201)
- 35a55c5ba fix(windows): quote Expand-Archive fallback paths that contain apostrophes
- a10e3af41 fix(dictation): clip pill command menu hover to its rounded corners (#2227)
- 6d56d75e7 fix(tinfoil): delist the retired deepseek-v4-flash — canary probe, startup remap, fixtures (#2250)
- 3e57c9d06 fix(dictation): keep the pill's right-click menu inside its window at Center and Bottom Left (#2212)
- 386333f19 fix(dictation): prioritize voice agent over translation in route kind resolution (#2309)
- 9dd40faa7 Allow local dictation setup without an assistant model (#2400)
- e7a39295c fix(linux): prevent target detection from delaying dictation (#1945)
- b6442f854 Add an echo-cancellation toggle for meeting recording (#1135)
- 63c3362ea Meeting notes: enable live speaker identification on Linux (#2453)
- 43db446e1 fix(meetings): wait for an in-flight local chunk before stopping (#2803)
- f1b1aa190 fix(windows): stop AltGr from triggering Ctrl+Alt hotkeys (#2835)
- b3190c18d fix(startup): explain single-instance lock exit (#3087)
- 7eeb1709f fix(deepgram): use multilingual mode when language is Auto (#3097)
- 2047a7c2d fix(deepgram): Unblock cold note recording startup (#3156)

## Skipped, did not apply cleanly (87)
- 9789e4664 fix(transcription): repair BYOK Deepgram and AssemblyAI streaming (#2149)
- a1646d5c4 fix(whisper): stop local transcription dropping audio at window boundaries (#2152)
- 1b41ce5f4 perf(dictation): faster mic start on Windows, concurrent Parakeet segments, no everyday words in AutoLearn (#2178)
- 878e75875 fix(dictation): stop Chromium's Windows mic aliases defeating the device pin (#2180)
- 7f6a85359 perf(dictation): hand local engines a raw 16 kHz copy instead of decoding WebM (#2179)
- 23e2e23a4 fix(settings): inherit dictation local STT provider for upload and meeting (#2033)
- 76ebb719d fix(meeting): ignore late stderr from inactive child in WindowsLoopbackAudioManager (#2016) (#2017)
- bc404ff1e fix(dictation): stop restacking the pill on every live transcript chunk (#2185)
- 941c7fb95 fix(meetings): keep the recording timer across note switches and offer the AI summary when a meeting auto-ends (#2162)
- 685fceabd fix(linux): keep the dictation pill hoverable after the first hover, and visible after Retry (#2161)
- 450f50f98 fix: prevent silent dictation truncation during Gemini cleanup (#2092)
- 906689525  feat(linux):  extend native Hyprland shortcut support for voice agent, translation and meeting hotkey (#1811)
- a77fdce34 feat(windows): preserve tray identity in signed production builds (#2272)
- 1ab40c187 chore(build): stop publishing the Windows portable build (#2301)
- 23c28cadb fix(notes): summarise long recordings in parts when the local model cannot fit them (#2172)
- 474c9bad0 fix(meetings): save a live meeting's transcript when the window reloads (#2315)
- 67dee550d feat(dictation): stream Orukeet through managed Cloud sessions (#2231)
- 5e74e7c9b fix(resources): Release unused search and meeting detection resources (#2299)
- bc46aaf6c fix(dictation): Keep the capture when managed Orukeet refuses a recording (#2341)
- 9d9980ae9 feat(dictation): Re-transcribe Orukeet dictations in unsupported languages (#2339)
- def8b7c40 fix(dictation): Fail over a stalled managed Orukeet stream within seconds (#2387)
- ee0104e5c fix(notes): don't crash the note editor when Join & transcribe opens a meeting note (#2404)
- 43c0d28bf fix(dictation): fall back to the Cloud upload when the Orukeet session request times out (#2422)
- 23e5668a1 fix(meetings): keep the Windows silent-capture check armed for the whole call (#2233)
- db095baa9 fix(windows): stop offering hotkeys the missing key listener can't fire (#2239)
- 13afd03e5 fix(diarization): stop phantom speakers in uploaded recordings (#2403)
- 29d1e5787 fix: hide declined meetings from Home after calendar sync (#2431)
- 196937c48 fix(meetings): never resume a teammate's note on Join & transcribe (#2442)
- 58e8cb00d fix(whisper): save and show why GPU acceleration fell back to CPU (#2317)
- c41ee0f9a fix(whisper): GPU card follow-ups — hex crash codes, live Retry in Settings, show the pack in use (#2335)
- 7dd3df6ee docs: correct the Windows key listener binary source in CLAUDE.md (#2311)
- 6478f1cb4 feat: choose a meeting folder from the notification (#2511)
- 9a115143e fix(meetings): offer sign-in when a Cloud note recording has no valid session (#2435)
- a7e64f61e fix(meetings): don't reuse a prepared meeting connection after a key save (#2543)
- 5ee1e803b fix(hotkeys): await startup registration before validating Hold (#2326)
- 9a64e8c10 fix(audio): keep in-progress dictation audio recoverable after a hung or crashed main process (#2073) (#2099)
- dacba9bd2 fix(linux:meetings): filter production captures from Linux prompts (#1916)
- ce2252b66 fix(dictation): Finalize the streaming provider the recording started on (#2434)
- a7c64aa6d fix(dictation): strip a dictionary list recited after the speech (#2581) (#2586)
- 0a2f59867 fix(dictation): keep local cleanup off Cloud when cleanupCloudMode is stale (#2713)
- 1cd25b0ed fix(gpu): deliver GPU pack notices to dictation panel for start-minimized users (#2554) (#2565)
- 9434865ba fix(dictation): warn when cleanup is on but no model can run (#2634)
- bad29ce9f fix(meetings): keep a resumed note's earlier rows out of its diarization merge (#2737)
- 37d5038fe fix(meetings): keep a resumed note's speaker ids distinct per session (#2778)
- 82b529122 fix(whisper): pass an ASCII-safe VAD model path on Windows (#1208) (#2623)
- f2d99b1f0 fix(linux): keep the dictation pill above each monitor's own KDE panel (#2624)
- 26b320d36 fix(meetings): keep echo-deduped mic rows from saving epoch timestamps (#2791)
- 626acf75e feat(tone-style): write dictation cleanup in your tone for each kind of app (#2654)
- 0944cb111 fix(meetings): align mic to the system reference on Windows and Linux helpers (#2818)
- 130a0c46e fix(meetings): keep a plain-text transcript when recording again into its note (#2819)
- 4933da18f refactor(agent): remove the dictation window's assistant panel and companion pill
- 9ec113c0e fix(agent): no dictation starts from the pill while the assistant records
- e037a328d fix(agent): Ask assistant stops a take into the draft, and waits out dictation
- f19229117 feat(whisper): verify GPU backends and add Vulkan fallback (#1982)
- 101e7fe17 fix(meetings): replace the post-recording cooldown instead of stacking it (#2898)
- 369be9b0a fix(meetings): release detections the onboarding gate suppresses (#2900)
- 598215972 fix(notes): keep the calendar event name as a meeting's title (#3052)
- dd20b2c69 fix(ui): give every toast the dictation error card's design (#3051)
- 706fd72f9 fix(schema): keep remote Whisper and Parakeet entries in acceptCatalog
- 4d45e380d fix(dictation): Record a press made while a cancelled mic open settles
- 1310d8fc5 fix(agent): Lift the agent above the dictation pill only while the pill is low
- ff6ed6d6a fix(dictation): start recording without waiting for the default-mic lookup (#3098)
- 744b34a84 fix(windows): keep the pill clickable and draggable after it is shown again (#3058)
- 3c9ee2cdc fix(meetings): size transcript rows by their words when matching speakers (#3162)
- 4cb0866ff fix(meetings): drop short wrong-script fragments from meeting transcripts (#3160)
- 9db5382e6 fix(test): read the Windows hotwords ACL without Get-Acl (#3178)
- 2eb67aa55 feat(product-events): Report finished dictation for the first 200 words (#3096)
- 843dc0472 fix(whisper): retry a GPU that worked this session instead of disabling it (#2500)
- 227ffe34f fix(windows): limit the floating icon hit target to the pill (#3234)
- 0fd6ddf79 feat(meetings): keep a local audit log of meeting recording starts and stops (#3179)
- 7a7a5578b perf(dictation): open and stop the mic without waiting for the pill to paint (#3187)
- e24ca5e87 fix(dictation): Refetch the STT config when the account changes (#3308)
- 9f3246578 perf(dictation): pre-warm the local cleanup model when a dictation starts (#3186)
- 78f8b3477 fix(linux): ignore peak meters when prompting for meetings (#3126)
- 782416058 fix(dictation): drop no-speech segments from cloud Whisper transcripts (#3128)
- 6240d3616 feat(transcription): add ElevenLabs Scribe v2 as a batch BYOK provider (#2968)
- 7bc018e73 feat(transcription): add AssemblyAI Dictation as a batch model (#3177)
- ee68dd1fc feat(transcription): add ElevenLabs Scribe v3 Realtime for Note Recording (#2971)
- f463347dc fix(settings): stop Note Recording and Upload pickers saving a fallback on mount (#3329)
- e07b77382 fix(elevenlabs): reject wrong keys, end short taps as silence, retry refused keyterms (#3362)
- 7970fda82 feat(model-registry): add AssemblyAI Dictation (#3394)
- 02e8a4766 feat(meetings): Mute the microphone during a note recording (#3385)
- 62546b70a feat(notes): show and manage subfolders in the notes sidebar (2/2) (#3002)
- 570ebd9a3 fix(linux): Stop AT-SPI helpers leaking pidfds into other apps (#3417)
- 7500c6a70 refactor(elevenlabs): route the dictation proxy and model rules through shared paths (#3418)
- 8663a7fdc fix(elevenlabs): keep words and timing in Note Recording through cuts, drops and stops (#3421)
- 9a5aca88d fix(windows): sign native modules so Smart App Control can load them (#3422)
