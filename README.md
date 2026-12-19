# Parallel

[Parallel](https://liveinparallel.com/) lets you move through a live audience and hear the same performance from different seats. **Foo Fighters · My Hero** is selected by default. Each concert has its own mix settings and timing adjustments. The original YouTube videos require an internet connection.

| Song | Concert | Cameras | Length |
| --- | --- | ---: | ---: |
| [My Hero · Foo Fighters with Shane Hawkins](https://liveinparallel.com/?song=my-hero) | Wembley Stadium, London · Sep 3, 2022 | 11 | 4:42 |
| [Creep · Radiohead](https://liveinparallel.com/?song=creep) | Parque Simón Bolívar, Bogotá · Apr 25, 2018 | 9 | 4:24 |
| [Don’t Look Back in Anger · Oasis](https://liveinparallel.com/?song=dont-look-back-in-anger) | Principality Stadium, Cardiff · Jul 4, 2025 | 9 | 4:40 |

## Contribute

Parallel is a static site by [Daniel Hernandez](https://github.com/danielhernandezs). You can run it locally without a build step. To suggest a new camera, [open an issue](https://github.com/danielhernandezs/live-in-parallel/issues) with the original YouTube link, venue, date and a timestamp for a clear musical cue. Check that the recording is from the same performance.

For a code change, fork the project and open a pull request against `main`. Camera timings live in [concerts.js](concerts.js) and channel credits in [credits.js](credits.js). Test the first and last choruses, seeking and a camera change. Keep recordings and private configuration out of the repository.

## Start a session

On a Mac with Python 3, double-click **Start Parallel.command** in Finder. It opens [Parallel](http://localhost:8240/) and starts a local server if needed. Leave its Terminal window open while you watch. Press **Control-C** there to stop the server.

You can also run `python3 -m http.server 8240 --bind 127.0.0.1` in this folder and open [Parallel](http://localhost:8240/).

Opening `index.html` from Finder switches to the running server when available. A page opened from disk cannot send the HTTP referrer YouTube requires for embedded playback and can trigger [error 153](https://developers.google.com/youtube/iframe_api_reference#onError). Without a server you can still choose **Use local videos** and load the recordings for the selected concert.

Put on headphones. On a phone, turn the screen sideways for a wider view.

Choose a concert from the lineup. Parallel buffers the cameras in silence and shows the progress on the play button. The song stays at **0:00** until you select **Step inside**, which starts it with sound. You can select it while cameras are still loading. The concert begins as soon as camera 01 is ready and the rest join in sync. During playback, select the song title at the top to switch concerts.

**Sphere** opens with the official broadcast (01) at Wembley, Thom and Jonny (02) in Bogotá or a close-up of Noel (04) in Cardiff. Tap the main view to pause or resume. Select another view to bring it to the center.

## About and Camera 12

Before you step inside, select **By Daniel Hernandez** for LinkedIn, GitHub and email links. During playback it opens the same credits as **About**.

Click **About** to fade Daniel Hernandez’s video and credits into the camera closest to the center of the screen. They travel with that camera as you orbit, pan, zoom or switch to Grid. Auto keeps its course. When the recording is unavailable, the credits appear over the original concert footage.

The personal video follows the concert’s play, pause and seek controls. Once in sync, the vocal follows that camera’s volume and stereo position. The concert fades down to make room for it. Click **About** again or press **Esc** to stop the vocal and return to the original mix. **Mute** silences both the concert and the vocal. Turn off **Solo** to hear Camera 12.

### Record and preview a take

1. Listen to the exact Parallel performance through headphones so the camera microphone captures your voice alone. Record horizontally in 16:9, leaving the lower third clear for the text. Start recording a few seconds before playback. For **My Hero**, keep one continuous take through the applause at **4:42**. An MP4 with H.264 video and AAC audio works well.
2. On [localhost](http://localhost:8240/), choose the matching song and select **Mix → Camera 12 → Try a video**. Choose the file, then select **Open About**. The preview stays on your device and clears when you reload or change songs.
3. In **Mix**, set **Video time at song start** in seconds. If the song begins 3.2 seconds into your recording, enter `3.2`. If the clip begins 45 seconds into the song, enter `-45`. Increase the value if your voice sounds late. Check the first and last choruses in **About**.
4. To keep the take locally, place the file alongside `index.html` and edit the matching entry in [creator.js](creator.js). For example, use `"my-hero": { src: "my-hero-vocal.mp4", offset: 3.2, level: 0.85 }`. Set `level` between 0 and 1. Leave `src` empty for songs without a recording. Reload to check the saved take.

For a saved recording, use **Start Parallel.command** to serve video byte ranges so the browser can load the part you seek to. On a web host, keep the video on the same origin and enable byte ranges.

[creator.js](creator.js) also holds the name and roles shown in **About**. Set `url` to link the name to a portfolio, or leave it blank to show the name as text. The LinkedIn, GitHub and email icons come from `links`.

## Explore the Sphere

- **Orbit** lets you drag in any direction to rotate the Sphere. To turn horizontally, hold **Shift** while scrolling the mouse wheel or swipe sideways with two fingers on a trackpad.
- **Pan** lets you move the frame without rotating the Sphere. You can also hold **Shift** as you start dragging or drag with the right or middle mouse button.
- **Zoom** starts at 109%. Scroll over the point you want to zoom in on. The **+** and **−** buttons adjust zoom by 15 percentage points per click. The slider moves one point at a time. On a touchscreen, pinch or spread two fingers to zoom and move them together to pan.
- **Select the zoom percentage** to fill the window with the main camera. The picture keeps its proportions and crops at the edges to fit the screen. Select the percentage again to return to 109%.
- **Reset camera** centers the main view, returns the zoom to 109% and switches to **Orbit**.

When you finish dragging, the view stays where you left it. The camera closest to the center becomes the main view. In **Center** mode, the mix follows that camera once it’s in sync.

### Automatic tour

Each concert starts in **Auto**. In **Sphere**, the tour starts when the cameras begin playing. Select **Auto** or press **A** to stop or restart the tour. Pausing and resuming keeps your chosen mode. Replaying a finished concert in **Sphere** turns **Auto** back on.

On phones each concert loads five chosen cameras instead of all of them, listed in `phone` in `concerts.js`. They overlap and blend into one column in portrait and one row in landscape.

The tour spends about nine seconds on each view. During **My Hero** all eleven positions stay in the tour through the last chord. With the **Center** mix, the sound follows the nearest available camera. You can still zoom during the tour. Drag the Sphere, choose another camera or switch to **Grid** to take manual control.

### Grid and full screen

**Grid** gives you access to YouTube controls and links. Sphere gestures are disabled in this view. Press **V** to return to the same framing or select the crosshair beside a recording to center it.

In **Grid** and **Mix**, select the avatar, @handle or original title to open that video on YouTube in a new tab. The credit follows the recording currently on screen, including the opening and closing edits. If the avatar is unavailable, the channel’s initial appears instead. A local replacement shows its filename.

**Sphere** fills the window behind the controls. During playback the controls and shading fade away after four seconds of inactivity. Move the pointer or tap to bring them back. Press **F** to toggle browser full screen.

## Keyboard shortcuts

| Key | Action |
| --- | --- |
| 1–9 | Center a camera by number |
| Shift+1, Shift+2 | Center Wembley camera 10 or 11 |
| ←, →, ↑, ↓ | Center the next camera in that direction |
| A | Toggle Auto in Sphere |
| + or = | Zoom in by 15 percentage points in Sphere |
| − | Zoom out by 15 percentage points in Sphere |
| 0 | Reset camera in Sphere |
| V | Switch between Sphere and Grid |
| Esc | Close About or Mix, or return to Sphere from Grid |
| F | Enter or exit full screen |
| Space | Start, pause or resume |
| M | Mute or unmute the mix |
| R | Resync the cameras |

The camera shortcuts and the arrow keys also take you from Grid back to Sphere. When a slider has focus, the arrow keys adjust it. After you interact with a YouTube player, click elsewhere on the page to use Parallel’s shortcuts again.

## Mix the audio

Camera 01 keeps time for the session even when you switch views. Open **Mix** to choose from four modes.

- **Center** is the default. The main camera plays at 60% and each of the other synchronized cameras at 25%. When you switch cameras, the mix crossfades between them over 400 ms. If the new camera is still syncing, the previous one stays in the foreground. If that camera is unavailable, another synchronized camera takes over.
- **Music** plays only camera 01 at 85%. Choose this mode if you hear doubled drum hits.
- **Crowd** combines camera 01 at 85% with camera 03 at 12% for more audience sound.
- **My mix** recalls your custom levels. Moving a volume slider or muting an individual camera switches to this mode. Levels stay fixed as you turn the Sphere.

Select **Solo** to isolate a camera and select it again to return to the mix. To track down a doubled drum hit, start with **Music** and bring in the other cameras one at a time at low volume. If a camera sounds late, press **+** in its row. If it sounds early, press **−**. Each press adjusts timing by 5 ms on top of the song’s calibration.

Your browser saves manual timing adjustments and **My mix** levels. **Reset** returns to **Center**, unmutes the mix, turns off **Solo** and clears manual timing adjustments. It keeps the automatic offsets and your **My mix** levels. Select **Done** to close the mixer.

### Directional stereo

Use headphones and select **Mix → Test stereo**. Playback pauses and a short sequence of synthesized tones moves across the visible cameras. The outline marks the camera you hear. You can orbit during the test. **Esc** or **Stop test** ends it early.

Embedded [YouTube players](https://developers.google.com/youtube/iframe_api_reference#Changing_the_player_volume) keep their original stereo. Parallel can adjust their levels. To hear each recording move left and right with the picture, use **Mix → Add videos** and select matching untrimmed video files from your device. Name them by camera number, such as `01.mp4` and `02.mp4`, or include the corresponding video ID in each filename. The source tables below list each concert’s camera order.

Each file replaces that camera’s picture and sound for the session. Files stay on your device. Other cameras keep using YouTube. **Restore YouTube** clears the local selection. Press play to resume after changing sources.

**Stereo width** adjusts the pan of local videos and test tones. At 0% each source keeps its own original balance. At 100% a side camera can move all the way to one ear. The default is 85%. The pan follows the on-screen position during Auto, Orbit, Pan, zoom and Grid changes. It adds no delay between audio channels.

### How playback stays in sync

The first play starts with camera 01 and opens the **Center** mix within 0.4 seconds. When you resume or seek, Parallel prepares the cameras in silence for up to 5.5 seconds. In **Center** mode, once the videos start, it waits up to 1.6 more seconds for the audio tracks to come in together. A slower camera joins as soon as it catches up. The sync indicator shows how many cameras covering this part of the song match the shared clock, based on the playback times the players report.

If camera 01 stalls during playback, the other synchronized microphones keep playing on the page’s clock. If none are active in the mix, the players wait up to three seconds before switching clocks. Camera 01 takes over again once it catches up. In **Music** mode, the audio stays silent until camera 01 returns. You can use **Solo** to listen to another camera in the meantime.

## Timing and sources

`concerts.js` holds the timing and short Sphere labels. `credits.js` maps each YouTube video ID to the original title, channel name, handle, channel URL and avatar URL. When adding a recording, include a credit for each upload used in the camera, including any opening or closing edit.

### My Hero · Wembley Stadium

All eleven channels show the September 3, 2022 tribute at Wembley Stadium. Camera 01 opens at 67.85 seconds in MTV’s broadcast, just before Shane Hawkins counts in. The other recordings use the same clock. Their starting positions include the audio corrections measured against the broadcast.

Cameras 05 and 06 run continuously from the count-in through the applause. Sphere rotates Will Dawson’s sideways recording to landscape. Grid preserves the original player controls. A negative offset in the table means that the source begins after the shared clock starts.

| Camera | YouTube source | View | Source time at 0:00 |
| --- | --- | --- | ---: |
| 01 | [MTV](https://www.youtube.com/watch?v=P2KnD7sfpoA) | Shane Hawkins · 2022 | 67.85 s |
| 02 | [DORDANZOLA](https://www.youtube.com/watch?v=UgDrDTSkJEo) | Stadium wide | 50.185 s |
| 03 | [Abhishek Dobhal](https://www.youtube.com/watch?v=s18tiDwXuMk) | Stage right | 23.875 s |
| 04 | [Cherie’s Music Corner](https://www.youtube.com/watch?v=rm_WJNlLCqg) | Side screens | 7.64 s |
| 05 | [Bobfro Drums](https://www.youtube.com/watch?v=wsBsGL0HurI) | Upper stands | 2.516 s |
| 06 | [Will Dawson](https://www.youtube.com/watch?v=ZYHO6F3acVA) | From the pitch | 13.985 s |
| 07 | [RockDuck313](https://www.youtube.com/watch?v=d6pPRJfi5fI) | In the crowd | 2.89 s |
| 08 | [Joonas Turunen](https://www.youtube.com/watch?v=f0lLel8Kh9o) | Floor view | 18.865 s |
| 09 | [Andrew Tickner](https://www.youtube.com/watch?v=E0E3wEj29uE) | Crowd lights · 360° | −22.417 s |
| 10 | [Laura Hadley](https://www.youtube.com/watch?v=qBfXN_3eUjU) | Stadium panorama | −26.213 s |
| 11 | [Slayer (•̀ᴗ•́)](https://www.youtube.com/watch?v=yVuKxaavDRA) | Far stands | −15.6 s |

### Additional Wembley angles

Six channels change sources once to cover the opening or the closing seconds. The incoming player starts muted and takes over when synchronized. The camera number, volume and selection stay in place. Grid links to the recording currently on screen. A local file replaces its channel for the duration of that file and disables the automatic edit on that channel.

| Channel | Interval | YouTube source | Source time at 0:00 |
| --- | --- | --- | ---: |
| 03 | From 4:32 | [KAT P](https://www.youtube.com/watch?v=qXTpvJ2Adr4) | −103.568 s |
| 04 | From 4:35 | [Very Random Channel](https://www.youtube.com/watch?v=piyFfx6pSIk) | −61.645 s |
| 07 | From 4:38 | [Riccardo Scuotto](https://www.youtube.com/watch?v=6jenk1JnHVc) | −163.055 s |
| 09 | First 29 s | [Michael J. Keplinger](https://www.youtube.com/watch?v=Z5MJNjRtN6A) | 25.795 s |
| 10 | First 33 s | [Lauren Wallace](https://www.youtube.com/watch?v=OGT9DnzxEyw) | 5.925 s |
| 11 | First 22 s | [KieranXLeigh](https://www.youtube.com/watch?v=6_unAg-ZsCY) | 0.055 s |

### Creep · Bogotá

Cameras 01–05 cover the intro. Cameras 06–09 join as their recordings begin, all by **0:15**. The shared timeline runs for 4 minutes and 24 seconds. Some recordings end before the song does. The first flash of stage lighting, around **1:01** on the shared timeline, serves as the visual reference. The table lists when that flash occurs in each original video.

The audio offsets were estimated by correlating two percussion clips from the choruses with the same passages in camera 01. **Center** applies the offsets to all nine cameras, even with **Solo** active, so switching views only changes the levels. Other modes apply offsets to the cameras in the mix. Muting the entire mix preserves synchronization.

Parallel adds each offset to the video’s playback position. YouTube moves audio and video together, so advancing the sound also advances the picture. Timing precision varies by player, and you may still hear some echo when mixing recordings.

| Camera | YouTube source | Approx. first flash | Audio offset |
| --- | --- | ---: | ---: |
| 01 | [Erika Zúñiga](https://www.youtube.com/watch?v=6APGEcz7ixA) | 90.2 s | 0 ms |
| 02 | [Luis Eduardo Manrique Rivas](https://www.youtube.com/watch?v=-4mBFDvRacw) | 65.0 s | +30 ms |
| 03 | [DaVindie](https://www.youtube.com/watch?v=PKwDbUYuA8c) | 62.4 s | +113 ms |
| 04 | [Eduardo Muñoz Bernales](https://www.youtube.com/watch?v=lK3vQPDmFA8) | 60.9 s | +225 ms |
| 05 | [Alejandro Balcazár](https://www.youtube.com/watch?v=SvMahoC2DwU) | 62.7 s | +270 ms |
| 06 | [Angélica H](https://www.youtube.com/watch?v=ouADFxXvcxA) | 54.0 s | +40 ms |
| 07 | [Music tree channel](https://www.youtube.com/watch?v=nelEkGcadTA) | 53.0 s | +71 ms |
| 08 | [Creaplast Gerencia Camilo Arroyave](https://www.youtube.com/watch?v=XZmS3c9wusI) | 50.8 s | +64 ms |
| 09 | [Felipe Colonia](https://www.youtube.com/watch?v=zMld56AaOeM) | 46.2 s | +159 ms |

### Don’t Look Back in Anger · Cardiff

All nine views come from July 4, 2025. Camera 01 starts just before the piano. Camera 08 joins after 4.253 seconds. Camera 09 opens with [Mike Drum Covers](https://www.youtube.com/watch?v=V7FJ4UuSLa4&t=6122s) at 6122.469 seconds in the full concert and switches to Richard Ellis at 0:21. The offsets include audio alignment against camera 01.

| Camera | YouTube source | View | Source time at 0:00 |
| --- | --- | --- | ---: |
| 01 | [rocknpics](https://www.youtube.com/watch?v=MEVq0XXEwQI) | Stadium wide | 25 s |
| 02 | [Denmark Street Pedal](https://www.youtube.com/watch?v=J2To_X_eDkQ) | Stage left | 19.508 s |
| 03 | [Sergi M. L.](https://www.youtube.com/watch?v=m4r8gc0FqUo) | Down front | 11.246 s |
| 04 | [MASA’s From The Venue](https://www.youtube.com/watch?v=B8_2IW6ZZH4) | Noel close-up | 4.864 s |
| 05 | [よん](https://www.youtube.com/watch?v=Kqj6pn1VUPg) | Side screens | 1.987 s |
| 06 | [Tim Westaway](https://www.youtube.com/watch?v=sC28vSdyfH0) | In the crowd | 0.296 s |
| 07 | [11iamrosskenny](https://www.youtube.com/watch?v=2DqaEb09FBA) | Upper tier | 1.959 s |
| 08 | [John Wick](https://www.youtube.com/watch?v=Fz8sr9ipBZA) | From the rafters | −4.253 s |
| 09 | [Richard Ellis](https://www.youtube.com/watch?v=49qlKpoHIMA) | Stage right | −6.975 s |

## Playback issues

Ads, embedding restrictions and network delays can affect each video independently. If a camera freezes, press play on that video in **Grid**, then click elsewhere on the page and press **R**. If **Retry** appears, select it to reload just that camera.
