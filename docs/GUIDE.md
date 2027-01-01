# The Clankbox guide

The long version of Help. The website guide at `https://clankbox.app/guide/` is
made from this file, one page or section per heading. Help in the app keeps only
the basics and links there. Names in **bold** are written on the screen exactly
like that. `test/guide.test.js` looks for each of them in the app, so change a
name here when it changes there.

## Your first beat

The same steps are in Help.

1. Click **New Project** (+) at the top left, then **Blank Project**. The **Beat Grid** shows one row for each drum, with 16 boxes. If you don’t see it, press F6.
2. In the row **Kick**, click the boxes 1, 5, 9 and 13. That is the pulse.
3. In the row **Clap**, click the boxes 5 and 13.
4. In the row **Closed Hat**, click every second box: 1, 3, 5 and so on.
5. Press Space. Your beat plays round and round. Click more boxes while it plays, and right-click a box to clear it.
6. Click the big number beside **BPM**, type 100 and press Enter. Now it is slower. Try 140.
7. Click **Add Channel**, then **FM Duo**. Close its window and click a few boxes in the new row: a melody sound joins in.
8. Click **Save in browser**, type a name, press Enter. For a sound file to send to a friend, click **Export**, then **Export WAV**.

## Turn your beat into a song

This goes on with that beat. The same steps are in Help.

1. In the **Beat Grid**, click the three dots beside the pattern’s name, then **Clone pattern**.
2. This copy is your second part. Click some boxes in its row **Snare**.
3. Press F5 for the **Timeline**. In its list choose Pattern 1, then click the first track under 1, 2 and 3.
4. Choose Pattern 1 copy there and click under 4.
5. Click **Song** and press Space. The parts play one after another.
6. Press F6. In the row **FM Duo**, click **FX**. The **Mixer** opens.
7. Click the first + under **Effects**, then **Delay**. Your melody echoes.
8. Click **Export**, then **Export WAV**.

## Finding your way around

Click to start the audio. Press Space to play and pause. Enter stops and goes back to the start.

The first time you hear Night Stocker, a song you can change as you like. You can open it again from **Open Project**.

- F6 opens the **Beat Grid**, F5 the **Timeline**, F7 the **Piano Roll**, F8 the **Browser** and F9 the **Mixer**.
- **Pattern** plays the pattern you are working on. **Song** plays the whole arrangement in the **Timeline**.
- A song with clips in its **Timeline** opens in **Song**, every other one in **Pattern**.
- While a song plays, the **Beat Grid** shows the pattern you hear. Change something in it, or pick a pattern, and that one stays until you press Play again.
- When a pattern is too long for the window, a shade at the right edge says that more steps follow.
- Double-click a pattern in the **Timeline** for its notes, or an audio clip to fit it to the tempo.

## Working with the keyboard alone

- Tab moves through the screen and Shift + Tab goes back. A ring shows where you are.
- Enter presses the button you moved to. When no button has been reached with Tab, Enter stops the song, and Space always plays or pauses.
- Arrow keys turn a focused knob or fader, and move between the choices of a group of buttons.
- Resizing panels and drawing in the graphs needs a mouse. The values can be typed instead: focus a knob and press Enter.

## Make a sound from nothing

From **Blank Project** choose **Add Channel**, then **Triple Osc**, pick a preset and draw notes. The arrows beside the preset go through its sounds. Then click **Piano Roll**, draw and press Space.

### Drawing notes

- A new note is as long as the last one you drew.
- **Snap** on **Line** follows the finest grid line at the current zoom, so zoom in for shorter notes. Hold Alt to place notes freely.
- **Paint** repeats notes and **Chord** puts several at once. What you painted last is selected: drag one of those notes, and all of them move.
- Double-click a note to change its start, length, MIDI key, velocity or pan.
- A channel uses steps or notes in a pattern. When you draw a note for a sound that has steps, its steps become notes, and its row shows them instead of the boxes. **Get the boxes back**, in the message and in the row, turns the notes back into steps. So does a right-click on the channel, then **Convert notes to steps**.
- Drag with the middle mouse button to move the view, with every tool and also from a note. Without a middle button, press V for **Hand**, and V again to go back.
- You can zoom out to 16 bars. Drawing in the dim area on the right makes the pattern longer, up to 256 steps.

### Placing patterns in the Timeline

- With **Paint**, click an empty place to put the chosen pattern there. Hold Ctrl and drag to paint a whole row.
- Drag an empty place to move the view. The middle mouse button does that with every tool, also on a clip. So does **Hand**. Press V for it and V again to go back.
- The view stays where you put it while you work. **Fit** shows the whole song.
- Drag a clip to move it, or its right edge to change its length. Hold Shift and drag to select several.
- A clip jumps in the steps of **Snap**, a whole bar at first. Hold Alt to move it freely.

### Record your voice

1. Put on headphones if you have some, and connect a microphone.
2. In the **Timeline**, click the track you want to sing on, then **Voice**. The first time, your browser asks whether Clankbox may use the microphone.
3. You hear one bar of clicks. Then the song plays, and you sing. The track shows a red bar as long as it records.
4. Press Space to finish. Your recording lies where you sang it, and **Listen** plays it from there.

It works for a guitar or anything else that makes a sound, too. While the song plays already, **Voice** starts at once and without clicks. If something lies on the track you chose, the recording goes to an empty one. The × in the red box throws the recording away. A recording can be 15 minutes long. If you close the page while it runs, the browser asks first.

To record several takes, switch **Region** on and set the loop to the part you want to sing. Every round is a take of its own, so sing it as often as you like. Then click your recording and choose **Takes**. **Listen** plays that part round and round while you click from take to take. The one you click last stays in the song. **Sing another** records one more take after a bar of clicks. If the first half is best in one take and the second half in another, use **Split** in the **Timeline** and choose for each part. A take that you stretched stays stretched while you try the others, and a new one is as long as what you sang to.

**Tune** changes the notes of your voice. Click your recording, then **Tune**. There are three ways:

- **Natural** puts you in key, and you still sound like a singer.
- **Hard** is the well-known snap: flat notes that jump, without slides.
- **Robot** puts every word on one note, or on the chords of your song. It works with speech and rap too. Choose the note under **Robot sings**.

**Voice alone** and **With the beat** play your recording round and round. Change the way while it plays, and the sound changes with it. **As sung** is what you recorded, to compare. Natural and Hard take the key from your song, or from your voice when the song has only drums. Change **Key** and **Scale** if it guessed wrong. In the picture the thin line is what you sang and the thick one is what comes out. **Keep** puts the result into the song as one more take. What you sang stays under **Takes**. It works best when only your voice is in the recording, so sing with headphones. If Clankbox can’t hear a clear voice, it says so. Then go closer to the microphone, or use Robot.

Clankbox asks once about your headphones. With them your voice is recorded just as it is, best **With a cable**. **Bluetooth** works too, but the voice sounds thinner, like on the telephone. Without headphones the browser takes the song out of the recording, and that changes your voice too. On some phones nothing of it is left. You change the answer under **Edit**, **Voice settings**.

Do your recordings sit late? Every computer needs a moment to play a sound and to hear it again, wireless headphones above all. Clankbox takes off what the browser tells it. If that is not right, choose **Measure** in **Voice settings** and hold your headphones to the microphone. Ten clicks later the number is right. It stays on this device and is not part of your song. If a number from the browser makes no sense, Clankbox does not use it, and your recording is kept in any case.

Recordings are kept in the folder My voice in the **Browser**. They stay on your computer. If the page closes while you sing, open Clankbox again: it asks whether to keep what you sang.

### Chop a loop into slices

A drum loop never quite fits your song, and you can't change a single hit in it. **Chop** solves both.

1. Click a loop in the **Timeline**, then **Chop**. For a sound that is not in the song yet, use the **…** beside it in the **Browser** and choose **Chop into slices**.
2. Click into the picture to hear a slice. The lines show where Clankbox cuts. **Sensitivity** finds more or fewer hits. Drag a line to move it, and double-click to add or remove one. Undo takes back your last cut.
3. Look at **Length of the loop**. If it is wrong, choose the right one or type the tempo under **Its tempo**. An end that only fades out does not count.
4. Click **Put on pads**.

Every slice is now on a drum pad, and a new pattern plays the loop as notes. It follows the tempo of your song, and the pitch stays. Open the **Piano Roll** and move, copy or leave out slices for a new beat. On the pads you can tune, mute or reverse each one. Your loop itself stays as it was.

For chords or a voice, cut by **1/4** or **1/8** instead of **Hits**. A loop can have up to 32 slices, 16 bars and one minute. When your song is much slower than the loop, small gaps appear between the slices.

### Fit a loop to your song

A loop at another tempo runs away from your song. **Stretch** makes it longer or shorter, and its pitch stays.

1. Click the clip in the **Timeline**, then **Stretch**. For a sound that is not in the song yet, use the **…** beside it in the **Browser** and choose **Stretch or change pitch**.
2. Check **Its tempo**. Clankbox finds it in most loops. If you know better, type it.
3. Under What it is, choose **Beat or song**, **Chords** or **One voice**.
4. Compare **Before** and **After**, then click **Keep**.

**Pitch** moves the sound up or down by up to 12 semitones, and its length stays. With **One voice** a singer still sounds like the same person. **Speed** makes a sound slower or faster without following your song.

When you change the tempo of your song later, a button in the **Timeline** says how many clips to fit. One click makes them all again. That always starts from the original, so nothing gets worse. To go back to the original, open **Stretch** again, choose **As it was** and set **Pitch** to 0.

If you cut the clip with **Split** before, only the piece you clicked changes, and the others stay where they are. Under What changes you can choose all pieces instead.

A sound can become at most twice as long or half as long. Small changes sound best. The copies are kept in the folder Stretched in the **Browser**.

### Playing a part of the song

Click or drag anywhere on the ruler of the **Timeline** to play from there. Hold Shift and drag at least a beat to loop a region, or use the region controls. Click the **Loop region on ×** button in the top bar to return to the whole song with Loop still on.

## Steps and notes

A channel uses steps or notes in each pattern.

- With notes, the **Beat Grid** shows a strip with a bar for each note. A thin line marks every four steps. Click the strip to open the **Piano Roll**.
- Adding a note to a channel with steps turns the steps into notes, and asks first when one would sound different.
- “Steps + notes” marks a channel of an older song that uses both. Both play. Click those words, or right-click the channel, to convert either way.
- Drum pads always use notes.

The **Piano Roll** also shows the channel’s steps in the **Beat Grid**, as outlines marked “step”. Select, move, transpose, delete or change their velocity there. The drawn length is how long a step sounds, and a dashed outline has a probability below 100%.

**Convert steps to notes** in the menu **Edit** replaces them with notes you can resize. **Convert notes to steps** goes back when every note fits the grid. A preset that starts at a random phase draws a new phase for a converted note, so its first moment can sound a little different.

With **Draw**, a click or a drag to the side makes a note. Drag up or down on an empty place to move the view.

**Song** at the top of the **Piano Roll** shows the channel in the whole song, with the name of each clip above its notes. You can look, listen and click the ruler there. Double-click a note to change it: its pattern opens at that note. **Pattern** takes you back.

### Arpeggio

**Arp** in the **Piano Roll** plays held notes one after another, with any instrument.

1. Draw a chord, or hold one on the keyboard.
2. Click **Arp**, then **Arpeggiator**.
3. Choose an **Order** and a **Speed**.

**Octaves** lets it climb further, **Gate** makes each note shorter or longer, and **Swing** moves every second one back. The notes you drew are dim now, and what plays is bright. In a recording your chord is written as you held it.

**Turn into notes** writes down what it plays in every pattern of the channel and switches it off, so you can change single notes. One Undo brings it back. **Random** plays another order at each place in the song, and writes down the first one. Steps of the **Beat Grid** play as they are.

Every key of the **Piano Roll** shows its name. Middle C, MIDI note 60, is shown as C5. Some programs call it C3 or C4.

## Drum pads

**Add Channel**, then **Drum pads**. Press **Starter beat** for a ready-made pattern, or draw your own. Adding pads never writes notes.

- Click a pad to play and select it. Right-click only plays it.
- Drag sounds from **Browser**, **Sounds**, onto a pad. On a filled pad the upper half replaces the sound and the lower half adds a layer.
- Each pad has its own **Play key**, and the **Piano Roll** shows pad names on those keys.
- To let a closed hat stop an open hat, give both the same **Cut** and **By** number under **Choke group**.
- **Output** sends a pad to its own mixer insert. Channel volume, pan and mute still apply to it.
- **Advanced** holds velocity layers for soft and hard hits, **Random layers** and a volume envelope. With the envelope off a pad plays its whole sound.
- The arrows change kits, and **Save kit** adds yours to the list in this browser.
- A ⚠ pad has lost its sound. Drop another one on it, or restore your library backup and reopen the song.

## Sampler

Click **Add Channel**, then **Sampler**, or drag a sound into the **Beat Grid**.

- Changing the speed of a sound also changes its pitch, like a record that turns faster. That goes for **Speed** in the **Sampler** and for **Clip tempo** in the **Timeline**. **Stretch** changes one without the other.
- A **Sampler** can hold a different recording for each range of keys. To try it, add Bowed string · Multi to the **Beat Grid** and open **Multisample zones** to edit the low, high and root MIDI keys. **Apply zones** or **Done** saves them.
- Layer assignments and sample trim markers stay in the song.

## Triple Osc

You find it in **Essentials**. Three oscillators sound together.

- Click a Shape button of an oscillator, or use the arrow keys.
- **Mix level** of oscillator 3 is its share of the whole mix. For oscillator 2 it is the share of what 3 leaves, and 1 gets the rest. The bar below shows all three.
- **Detune** and **Phase offset** are off in the middle. Above the middle they move the right side up or ahead, and below it the left.
- **AM from osc 3** uses oscillator 3 to pulse the first two, with its **Mix level** setting the depth.
- **Channel settings**, in the window header, holds the volume envelope, the filter, the cutoff and pitch envelopes, **Mono** and **Slide**. Switch on **Volume envelope** or **Filter** to use them. Older songs and presets open with both on and sound the same.

### Your own shape

**Custom** under Shape replaces the wave of that oscillator with a shape of your own. Pick a built-in one, or load a sound: the whole sound is squeezed into one cycle and repeated at the pitch you play, so you hear its outline as a tone and not the recording. Files that hold a single cycle work best. Silence at the start is skipped, and then only the first part up to the next silence is used. The shape is saved inside the song, so it needs no library backup.

## Hexa Synth

**Add Channel**, **Synths**, **Hexa Synth**. Start from **String ensemble**: **Mod X** on **Main** opens the filter and **Mod Y** adds vibrato. Raise **Voices** under **Unison** for a bigger section and **Detune** for a wider one.

- Six operators each draw a shape from 128 harmonics. Then **Morph**, **Tension**, **Skew**, **Fold**, **Darken** and **Noise** bend it.
- **Connections** decides what you hear: an operator plays From its column Into the row, the Filter 1 row sends to the filter, and nothing sounds without Out or FX. Point at a knob to see a zero.
- Each operator has Pan, Volume, Pitch and Phase articulations with an envelope, an LFO and six mappings. Click **Envelope**, **LFO** or a mapping, switch on **Use this curve** and drag its points. Right-click an envelope point to move the S marker.

## Wave Synth

**Add Channel**, **Synths**, **Wave Synth**. Go through the presets first: **Warehouse Growl** is a bass that talks, **Glass Cutter** a bright lead, **Slow Morning** a pad.

- Each oscillator moves through a table of waves. Drag across the picture and listen how **Position** changes the sound.
- Drag **LFO 1** from the lower half onto a knob. A ring shows how far the knob moves by itself, and **Amount** in the list sets it. **×** takes it off again.
- Click an LFO to draw it. Drag its points, bend the lines between them, and double-click for a new point. With **In time** on it follows your tempo.
- For a growl: **Mono** on, a bass note, **LFO 1** on **Position** and on **Cutoff**, and some **Drive**.
- For a wide sound raise **Voices** and **Detune**. For a deep one switch on **Sub**.
- **Load table** takes a WAV with one cycle, or with cycles of 2,048 samples in a row. The table stays inside your song.

## Acid Bass

**Add Channel**, **Synths**, **Acid Bass**. Click **New pattern** until you like the line, press **Play** and turn **Cutoff** slowly.

- **Scream** makes the filter whistle, **Sweep** and **Decay** say how far and how long each note opens it.
- In a pattern of more than 16 steps that has notes, **New pattern** changes only the steps you see. So the first half can stay while you look for a second one.
- In the steps, drag a note up or down. **A** makes it loud and bright, **S** lets it slide into the next one. A few of each are enough.
- In the **Piano Roll**, a note that reaches into the next one slides, and a loud one is an accent.
- For a whole song out of one line: automate **Cutoff**, let it rise over 16 bars, and add **Drive** near the top.

## Plucked Strings: a guitar in one minute

**Add Channel**, **Synths**, **Plucked Strings**. Take the string in the picture, pull it and let go. Then press **Chord**.

- Where you take the string is **Place**: near the end it sounds thin, in the middle round. How far you pull is **Force**.
- For a guitar that strums, draw a chord in the **Piano Roll**, turn **Strum** up and set **Hand** to **In turns**. The hand then goes down on the beat and up between the beats.
- For a harp or a thumb piano, set **Then** to **Ring on**, so that the strings sound into each other.
- For a muted bass, turn **Ring** and **Bright** down.
- **Metal** turns the string into a small bar of metal, like the tongues of a music box.

## Grain Cloud: a pad out of your voice

**Add Channel**, **Synths**, **Grain Cloud**. Press **Hear it** and drag in the picture.

- Record a long "aah" with **Record** in the **Browser**, then choose **Open in Grain Cloud** in its menu. Now the keys play your voice.
- Press **Freeze** where it sounds best. The cloud stays there for as long as you hold a key.
- Long grains flow: turn **Size** up and **Attack** too. Short ones crackle: turn **Size** down.
- If the notes are wrong, turn **Root** until they fit the song.
- Automate **Place** slowly over 16 bars, and one chord is enough for a whole part.

## FM Duo

Choose **FM Duo** in **Essentials** for bells, keys and bass.

- **Wave** brightens the modulator. **Pass-through** mixes in the modulator.
- Try the preset **Init** for a bright attack and **Sustain** for a lasting edge.
- **Velocity sensitivity** gives harder strikes more bite.

## Which instrument settings can move during a song

**Triple Osc** and **FM Duo** both support automation of channel volume and pan. **Triple Osc** can also move **Cutoff** and **Resonance**, and **FM Duo** its **Wave**. **Wave Synth** can move **Volume**, **Position**, **Level**, **Cutoff** and **Resonance**, **Acid Bass** all of its knobs, and **Plucked Strings** its **Ring** and **Bright**. A change of another setting is heard from the next note on.

## Layout and themes

- **Layout** lets you stack two panels, place them side by side or use a single panel. Drag the divider, or focus it and press arrow keys. The browser remembers the layout when storage is available.
- The panel marked **Shortcuts here** gets the keyboard. Click another one, or press Tab until you are in it, to move the mark.
- With **Pattern** on, press **Loop this pattern** in the **Piano Roll**. The pattern repeats and you hear a change on the next round.
- **Layout** also has eight themes under **Glow**. Studio is the calm one, with plain headings, small corners, hardly any glow, and knobs with a ring that shows the value. A theme changes the look of Clankbox at once, also while a song plays. It never changes a song or its own colours, and this browser remembers it.

## Mixer and effects

An insert is a strip of the **Mixer** with its own effects.

- Press **FX** on a playing channel, then route it to a free insert if needed. If other sounds share its insert, a line names them. **Give this one its own track** moves this channel to a free insert, **Use for all of them** leaves everything as it is. Click an empty slot and search for **Delay**. While its **Sync** is on, **Time** is dimmed and has no effect.
- If all inserts are busy, share an output from the **Beat Grid**. When you add an effect this way, the Mixer names the other channels on that insert.
- F9 and an empty effect slot open the studio effects: **Finisher**, **Compressor**, **Multiband compressor**, **Gate**, **Transient shaper**, **Stutter**, **Vocoder**, **Studio EQ**, **Limiter**, **Reverb** and **Soft clipper / shaper**. Select an effect to edit it or to load a preset.
- These effects need a part of the browser called AudioWorklet. If it is missing, or an effect stops, the badge at the bottom of the **Master** panel counts the faults. Click it for the list, which the Mixer and the **Export** panel show too. A new effect on the **Master** goes in front of the **Limiter** if that is the last one, so the peaks stay under control. Drag it to change the order. To start a stopped effect again, choose **Replace effect** and pick the same one: its settings stay. If AudioWorklet is missing, try clankbox.app, or a newer browser.

### Compressor: make a bass pump with the kick

Open the **Mixer** (F9), select the insert of the bass or pad, add **Compressor** and choose the **Kick sidechain** preset. **Sidechain** picks which insert controls the level. It listens after that insert’s effects and before its fader and mute, so a muted kick still works.

If other sounds share the kick’s insert, a line under the presets names them. Its button moves the kick to a free insert, without the effects of the shared one, and points **Sidechain** there. Choices that would cause feedback are not listed.

### Transient shaper: drums with more punch

Put **Transient shaper** on the insert of your drums and turn **Attack** up: each hit begins harder. **Body** to the left makes the drums dry and short, to the right the room around them grows. Turn **Level** down if it gets too loud.

### Multiband compressor: a louder song, a calmer bass

**Multiband compressor** presses the lows, the middle and the highs apart from each other. So a loud kick no longer pulls the voice down with it.

- For a whole song, put it last on the **Master** and choose **Louder master**. **Loudness** turns the song up, and **Ceiling** is a level it never passes. If the song sounds flat or tired, turn **Loudness** down again.
- For one sound, choose **Tame the bass** when some bass notes boom, **Glue the drums** on an insert with all drums, or **Bring the voice forward** on your voice.
- In the picture, the dashed line of a band is its threshold: what is louder gets pressed. The colour that hangs from the top shows how much. Drag the line up for less, or drag a white border sideways to choose what belongs to a band. **S** plays one band alone.
- **Neutral** leaves the sound as it was, so you can begin from nothing.

### Vocoder: a synth that speaks your words

**Vocoder** listens to your voice and lets a synth say the same. **Robot** in **Tune** makes a new take out of one recording. The Vocoder works while the song plays, with knobs you can turn and automate, and with any synth of your song.

1. Record your voice with **Voice** in the **Timeline**. Whispering, talking and rapping are fine, you don’t have to hit a note.
2. Right-click the track of the recording. Under **Audio clips to** choose an insert that nobody uses, then **Apply**.
3. In the **Mixer**, select that insert, click an empty slot and choose **Vocoder**. Press Play. It speaks on the chords of your song.

- **Every Word** is best when people should understand each word, also with a recording from a phone. It speaks on your chords. **Talking Robot** has one low note, **Choir Machine** is wide and soft, **Whisper Synth** has no note at all, and **Night Drive** glides from chord to chord.
- Words unclear? Turn **Release** down first, then **Clarity** up or down. **Hiss** is how much of each S and T comes from your own voice. If the room can be heard between the words, turn **Gate** up.
- **Plays** chooses between whole chords, only their roots, and one note that you set with **Pitch**. **Formant** makes the speaker smaller or bigger without changing the notes.
- **Synth** can be another insert, for example one with a pad that plays long chords. Only the words are to be heard? Pull the fader of that insert down, the Vocoder still hears it.

### Gate

**Gate** turns a sound down while it stays below **Threshold**. **Closed level** sets how much still passes, and 100% means no gating. Its lamp shows when it is open.

### Stutter: repeats, scratches and gates

**Stutter** plays a sound again from an earlier moment, in time with the song. Click one of its twelve patterns while the song plays, or load a preset.

- **Time** is the line that says which moment you hear. Straight up is the sound as it is. Where the line jumps down, something repeats. Where it falls, the sound runs backwards. **Volume** opens and closes the sound.
- Choose a ready line beside each name, or draw your own: double-click for a point, drag it, and drag the line between two points to bend it.
- For a fill at the end of every fourth bar, set **Pattern** to 1, which changes nothing, and automate it: right-click the knob.
- It works only while the song plays.

### Finisher: louder and fuller

Select the **Master** in the **Mixer**, add **Finisher** after the other effects and turn up **Amount**. Its modes are **Clean**, **Warm**, **Loud** and **Bright**. 0% changes nothing. Lower **Amount** if the mix sounds flat or distorted.

**Loud** and **Bright** can go over the ceiling of −0.5 dB between two samples of the file. In the test songs **Loud** reached up to +0.5 dB there and **Bright** up to +0.8 dB. A player or a streaming service can distort on such a peak. To stay clear of it, turn the **Master** fader down by 2 dB before you export.

### Studio EQ

Drag a numbered point for frequency and level. Turn the wheel over it for width, right-click it for the band type, Alt-click it to reset and Shift-click it to hear the band alone. The graph shows the actual seven-band response.

### Limiter

**Lookahead** adds 0–10 ms (4 ms to begin with). **Auto makeup** is off to begin with. It is on in instances converted from version 6 songs. With it off, the lower of **Threshold** and **Ceiling** limits the peaks.

### Reverb

Open **Advanced** for **High-cut**, which darkens the tail, and **Diffusion**, which runs from separate echoes to a dense wash.

### Shaper, and what delays do to timing

The 2× mode of the **Soft clipper / shaper** adds 15 frames of delay. The Shaper and the **Limiter** both align dry and wet paths inside the slot. Parallel strips can differ in time.

### Effects from older versions

**Kick ducking**, **Classic compressor** and **Classic limiter** are in **Legacy** and sound the same as before.

## Macro knobs

A macro knob moves several other knobs at once. Right-click a channel in the **Beat Grid**, then **Macro knobs**, **Add macro**, **Map target**.

- Each of four knobs can drive eight destinations.
- **Min** and **Max** are percentages of knob travel. **Invert** reverses it.
- Right-click the macro knob to automate it.
- A continuous destination can be mapped only once across all macros. Loops between macros are not possible.
- Cloning a channel copies the mappings local to it and leaves shared destinations with the original.
- Targets that are missing remain saved.

## Timeline automation

Automation moves a knob by itself while the song plays.

Right-click a channel level or pan, the filter of **Triple Osc**, **Advanced Synth** or **Sampler**, **Wave** of **FM Duo**, a mixer fader, pan or send, the master level or a supported effect knob. Choose **Create automation clip** to place one bar in the **Timeline**. The tempo stays the same for the whole song.

- Double-click the clip to edit it. Click to add a point, drag to move it, hold Shift for fine control and right-click to delete it.
- Select the left point of a line to switch it between **Segment · Linear** and **Segment · Hold**.
- Where two clips overlap, the one that starts later wins.
- When you stop, every knob goes back to the value in the song.
- WAV files of the song and of a region include automation. WAV files of a pattern leave it out.
- If the target is missing, the clip keeps its points.

## New, open and switch songs

- **New Project** offers **Blank Project** (120 BPM, 4/4) or **Starter Demo** (Night Shift). A blank song has no reverb sends. Click a step in its **Beat Grid** to add your first sound.
- **Open Project** lists recent saves and the example songs Night Stocker and Night Shift. **Open file** opens a song file, and you can also drop one on the window. Your library stays either way.
- **Open file** opens MIDI files too. See [Open a MIDI file](#open-a-midi-file).
- When you switch, **Save** keeps your changes in this browser first, **Discard** continues without saving and **Cancel** stays in the open song.
- When you come back, the large button goes on with the song you worked on last. The small one below it starts with an example.
- **Recover last session** says which song it brings back, from when, and whether that work was saved.
- Recovered work counts as unsaved until you save it. The window behind the name of your song lists earlier unsaved work under **Unsaved work kept for recovery**, until you save or discard it.
- Finish imports and exports and turn recording off before switching.
- A saved song that is damaged stays in the list with its name and can be saved to a file. It never hides the others.

## Open a MIDI file

Drop a `.mid` file on the window, or choose it with **Open Project** and **Open file**. A window shows its tempo, its length and every track with its number of notes. Take the tick away from tracks you don’t want. Nothing changes until you press one of the two buttons.

- **Open as a new song** makes a song with the tempo and time signature of the file. If you have unsaved work, it asks first.
- **Add to this song** puts the tracks into the song that is open, as new channels and patterns. Your tempo stays, and one Undo takes everything out again. The clips start at bar 1 on free tracks of the **Timeline**. If there is no room, they go behind your song.

Every track becomes a channel with a built-in sound of its kind: bass, keys, pad, lead and so on. A MIDI file holds notes and no sound, so it will not sound the way it did elsewhere. Double-click a channel to change its sound. Drums get a channel each, and the window names those that play on the nearest sound.

- Notes keep their start, length and strength exactly. Four bars make a pattern, and bars that repeat share one. A note that is held longer rings on under the next pattern, whose clip then lies one track lower.
- A song has one tempo, as a whole number, and one time signature. The window says when the file has more.
- The sustain pedal, pitch bend and volume changes are not taken over. The window names what your file has.
- Files of type 0 and 1 open, up to 4 MB. If a very long file does not fit, the window says how many bars do.

## Saving

**Save in browser** (Ctrl+S) keeps the song in this browser on this computer, in a store called IndexedDB. The first time, a song called Untitled asks for a name. Enter or a second Ctrl+S saves it. Always open Clankbox the same way, at clankbox.app or from the same downloaded file, or your songs will not be there. Deleting the browser’s site data deletes your songs too. Safari can also delete songs you don’t open for a week. Keep a copy there: **Copy link** or **Save to file**.

**Save to file** writes a file you can keep or send. It opens a window to choose the place where the browser has one. Otherwise the download setting of your browser decides where the file goes.

- A song of built-in sounds is always complete as a small JSON file.
- If the song uses sounds you imported or recorded, choose **Song with sounds**. The `.clankbox` file holds them too and sounds the same on another computer. When someone opens it, the sounds go into their library, and a sound that is already there is not added twice.
- **Song only** leaves those sounds out. They are silent on another computer.
- If this browser no longer has one of your sounds, the window names it. **Save anyway** writes the rest, and **Cancel** writes nothing.
- A damaged or incomplete file is refused, and nothing in your song or library changes.

A browser cannot confirm a download. **Save in browser** therefore gets a blue edge with a ring, and the song still counts as unsaved. Library backups work the same way.

**Export library backup**, in the menu of the **Browser**, saves all your sounds at once. When the backup has reached your disk, press **The file arrived** in the notice to record it. Song files that leave the sounds out need this backup. You can close the notice. It returns when you add another sound, or after a week.

### Share a song as a link

Click the chain beside **Save to file**, then **Copy link**. On a phone the button is called Share where the phone can pass a link on to other apps. The link opens the whole song: notes, settings and every name in it. Anyone who has the link can open the song, so do not share one you want to keep to yourself.

- Whoever opens the link sees the name of the song first. Nothing opens or plays until they click **Open this song**. On a phone the button says Play and the name, and one tap opens the song and plays it. It opens as a new song and never replaces a saved one. Save it to keep it.
- Sounds you recorded or imported are not in a link. The window says how many would be missing and offers **Song with sounds**, which makes a file instead.
- The song is stored locked on clankbox.app. Your browser locks it before it is sent, and the key is only in the link, behind the `#`. So we cannot open it. Nothing of the song is sent before you press **Copy link**.
- To have a stored song deleted, send us only the part of the link before the `#`.
- Without a connection you get a long link that holds the song itself, and Clankbox says so. Some chats cut messages above 2,000 characters, and a cut link does not open. Send it by mail then, or send the file.
- A link always shows the song as it was when you copied it.
- A link opens on clankbox.app. With a long one you can also add everything from `#song=` on to the address of a downloaded Clankbox.

### From your phone to your computer

1. On your computer, click **Open Project**, then **From my phone**. It shows six letters and a QR code.
2. On your phone, open the song, tap **Menu**, then **To my computer**.
3. Type the letters and tap **Send**.
4. The computer shows the name of the song. Click **Open this song**, or **Keep for later** to find it under your saved songs.

- You can also point the camera of the phone at the QR code. Some phones then open another browser than the one with your songs. It tells you so, and the letters always work.
- The letters work for ten minutes and for one song. Closing the window ends them.
- Your phone locks the song before it is sent. clankbox.app passes it on without storing it. With the QR code your phone also checks that the lock belongs to your computer. With typed letters it has to trust the website for that.
- A song with sounds you recorded or imported goes as a file. The phone offers **Save to file** then.
- The song stays on your phone, too. The two are separate from then on.

## On a phone

The phone is for the idea, and the computer is for finishing it. Hold the phone **sideways** to make beats. If your phone does not turn its picture, tap **Turn it for me**. Upright, Clankbox plays your song. **Show me how** answers one question, or lets you try everything once, step by step. It is under **Help** in the menu too. A tablet and a computer show the full studio.

- One finger does the same everywhere: tap a box to put a sound there, tap again to take it away, and swipe sideways to fill boxes or to make a note longer. Swipe up or down to see more rows.
- **Drums** has a row for each drum. Hold a box to make it quieter or louder, or to play it up to four times.
- **Melody** shows only notes that go together. Put as many on top of each other as you like, or tap **3 notes at once**. Hold a note to choose how long it is.
- Tap the name of a drum, or **Change the sound**. On a small phone that button only says **Sound**. Slide a finger over the coloured field: right is brighter, up is dirtier. **Echo** repeats the sound, **Hear it** plays it once, and **As it was** takes everything back.
- **Drum kit**, in the **Menu**, gives all drums other sounds at once. What you tapped stays.
- **Surprise me**, in the **Menu**, changes one or two boxes of your beat and never the first beat. Tap it again for another idea. Undo brings the one before back.
- **Tap it in** turns a rhythm that you tap with your finger into boxes. For two seconds the large button shows an example. Choose a drum and tap on it, as loosely as you like. When you stop, the rhythm stands in the boxes, tidied up. **Straighter** and **Looser** say how much, and **← Earlier** and **Later →** move all of it by one box. Tap more to add something, or **Start over**. It takes the place of what that drum had in the bar, and one Undo brings that back.
- The arrow at the top takes back your last change on the page you are on. When it is grey, your last change was somewhere else. The menu has an Undo for everything, and it says what it takes back.
- What you see is what plays. On Drums and Melody the part repeats, and on **Song** you hear the whole song. A dot beside the number of a bar says that something is in it, and a small green light says that it is playing. Change a bar that is not playing, and it comes next.
- **Song** has your parts from left to right. **+ Add a part** puts one at the end. Tap a part to play it **Again**, move it or **Remove** it. A change in a part is heard everywhere it plays.
- **Voice**, on **Song**, records you while the song plays. The first time it asks about headphones and plays ten clicks, to learn how late your phone is. After a bar of clicks you sing, and **Done** ends it. **With the beat** plays it in your song, round and round, and **Voice alone** without the rest. **Keep** leaves it in your song, and **Again** records one more take. If it does not sit on the beat, tap **Earlier** or **Later** while the song plays. Bluetooth needs that most, and there Clankbox remembers it for the next time. **Recordings** opens all of this again. **Tune**, in the same window, puts your voice in key or makes it a robot. The blue line in a part is your voice.
- **Look closer**: spread two fingers, or tap **Closer**. You see half as many boxes, twice as wide. Pinch, or tap **Whole bar**, to go back. It changes nothing in your song.
- **+** starts **A new beat of my own**, or adds a part to this song: a copy of the one you see, or an empty one. Your song stays in **My songs**.
- **Menu** has the volume of everything, the tempo, **Mix**, **New beat**, **My songs** and **Redo**, which brings back what you undid. Tap it again to close it. **Mix** has a fader, **Mute** and **Solo** for each sound.
- When you open a friend’s song from a link, it is your turn: change one thing and tap **Send it back**. Your own songs stay as they are. If both of you changed it, you have two songs, and the second one gets a 2 behind its name.
- Songs save themselves in that browser. The browser inside another app may keep them apart from your usual one, so **Share** a song you want to keep.

What the phone does not show stays in the song, and opens on a computer as before. If a call or another app takes the sound away, tap once to bring it back.

### Sounds that are missing

A sound that cannot be found by its content is muted, never swapped for another file with the same name. Choose **Replace…** in the message, or later click the name of your song and then **Check sounds**. Deleting a library sound first lists the projects, recovery copies and kits that use it.

## Presets and plugins

**Save preset** stores the settings of an instrument or effect in this browser. Choose a starred preset to recall it. **Plugins**, in the menu of the **Browser**, lists IDs, versions and availability of everything that is built in.

### Plugins from a file

Clankbox plays free plugins that other people made, as far as they come as a `.wclap.tar.gz` file. That is a CLAP plugin built for browsers. Only open files from people you trust.

1. Click **+ Add channel** and choose **Open instrument**. For an effect, click an empty slot in the **Mixer** and choose **Open effect**.
2. Click **Open plugin file** and choose the file. The window then says who made the plugin and which licence it has, and **Licence** shows the full text.
3. If the file brings sounds along, they stand in a list. Click one to hear it, or go through them with the arrows.
4. The knobs that matter most stand below. A big plugin shows the rest behind a button with their number, with a search. Right-click a knob to automate it, up to eight for each plugin.

Good to know:

- The file stays in this browser. The song holds the settings but never the plugin, and a library backup leaves it out too. So keep the file, and tell whoever gets your song which one it needs. Without it the song opens, that part is silent, and nothing is lost.
- A plugin that never answers is stopped after ten seconds. If one freezes the sound, the song opens without it next time, and **Try it again** gives it another chance.
- Plugins that play or change notes don’t work yet. Settings that are lists can’t be automated. On a phone these parts are silent, and Safari on a computer is not tested.
- **Pitch** also works between two keys. While you turn it, notes that already sound end with the next one. Under a **Layer**, the Layer’s own Pitch counts in whole keys only.
- A big synth can need as much of the computer as several of ours. If the sound breaks up, use fewer of them.

## Sounds and licences

- **Browser**, **Built-in drums** has the drums and below them two **Drum kits**. Click one to hear it. **+** gives all drums of your song the sounds of that kit, and your steps stay.
- **Browser**, **Synth sounds** lists basses, chords and leads. Click one to hear it, and drag it to the **Beat Grid** or click **+** to use it.
- **Browser**, **Sounds** searches names and tags and filters by licence. Click a sound to hear it, or drag it to a **Sampler**, the **Beat Grid** or the **Timeline**. Without dragging: right-click it and choose **Put in the Timeline**. It lands at the playhead, on a track with room.
- The 19 own / CC0 starter sounds are generated at 24 kHz.
- The menu beside a sound renames imports and sets author, source, licence, tags and root note. Choose CC0, CC-BY, own or unknown. If you did not make a sound yourself, note where it is from.
- Before a WAV, a library backup or a song with sounds is written, Clankbox asks **Did you make this sound yourself?** about sounds without a licence. It asks once for each sound. Sounds that need a credit are listed every time. Continue or cancel.
- Royalty-free does not mean that you may pass the sound itself on. Only generated or CC0 sounds may be bundled with Clankbox.

## Playback and export

**Export** starts on **Full song** when the Timeline has clips, and shows the length beside the range.

- **Extra time for tails** starts on **Until silent** for the full song: the file goes on until the last echo is gone, at most 12 seconds, and the window says how much was added. A pattern or a loop region starts on **None**, because a loop needs its exact length. You can always choose another value.

- A loop region exports its first pass, which plays the same as those bars in the full song.
- **Export stems**, in the window of **Export**, saves every channel as a WAV of its own, all in one zip. Drop them all at the start of another program and they fit. The effects of the master are not in them.
- **Export** shows the estimated memory for the WAV. At 512 MB or more, consider shorter loop regions. Firefox may schedule the entire selection before it starts to render.
- Layers play at note starts. A region that begins midway through a layer note skips that note.
- Trimming the left half of split audio moves the right half to its new end. Moving either half alone or deleting the left releases the link.

### The notes as a MIDI file

**Export MIDI** writes the notes of the range you choose, for another music program.

- **Full song** and **Loop region** hold what the Timeline plays as you hear it, swing included. Muted channels and tracks are left out. Every channel becomes a track with its name, and drums lie on channel 10 with their usual keys. Drum pads keep their own keys.
- A pattern holds all of its notes, also those of muted channels, in one track.
- A MIDI file holds notes, names, the tempo and the time signature. It can’t hold sounds, effects, volumes, automation or audio clips. If a note has to differ, for example a tuned kick, the window says so.
- Clankbox opens its own MIDI files too, with the same notes and new sounds. To keep a song, use **Save to file**.

## Knobs, faders and typed values

- **Master** in the top bar is the level of the whole song. It is the same control as the **Master** fader. It reads as a share of full level: a new song starts at 80%. Type 65% or a level such as −6 dB.
- Click the number of a knob, fader or slider to type a value, or focus the control and press Enter. Type in the displayed unit, such as 1.2k for Hz or −6 dB for level. Enter applies one edit and Escape cancels. A value outside the range becomes the nearest one that is allowed.
- Drag a knob vertically, or drag a fader along its track. Shift slows dragging. Double-click resets. The master level goes back to where it was when you opened the song.
- Wheel up increases and wheel down decreases. Hold Shift for fine steps, or Ctrl or Alt for coarse ones.
- Frequency-like controls move by ratios. Whole-number controls such as **Hold** round to whole values.

## Undo

Lasting changes to sound settings can be undone. A burst of the wheel is one edit. The history keeps up to 128 edits or 40 MB. Point at the undo count to see how much is used. While you type in a text field, its own editing shortcuts apply.

## Keyboard shortcuts

Help in the app lists all of them. On a Mac, press Cmd where this guide says Ctrl.

## Coming from another program

- F4 opens **Keys** and F8 the **Browser** here.
- Ctrl-drag copies notes and clips. Ctrl+B repeats them to the right.
- Glide is set per instrument, not per note.

## What we count

On clankbox.app we count how often the studio is opened, how many beats and WAVs are made and how many links are shared. Only the number, nothing about you. The downloaded file counts nothing.

<a id="report"></a>
## Report a problem

When something goes wrong, open **Help** and choose **Report a problem**. The button is also on the first screen when Clankbox cannot start, and under the name of your song.

1. Write what you did and what you expected. A sentence is enough.
2. Look at what the file will hold. All of it is shown before you save.
3. Choose **Save report**. This file is not sent by itself.
4. Send it as shown on the website. **Where to send it**, in the same window, opens that place. A screenshot helps.

- In the file: the version of Clankbox, your browser and system, the sound and storage state, the shape of the song in numbers, levels, effects that stopped, the last errors and the last things you pressed.
- Not in the file: the names of your songs, channels and sounds, your files and folders, and any sound. Your song goes in only if you tick **Include this song**, and then with its names and notes.

## Fonts and logo

The text is set in Figtree and the titles in Bowlby One, both under the SIL Open Font License 1.1. The letters x and s in the titles and the logo are our own, under the MIT licence of Clankbox. The full licence texts are in Help, under Sounds and licences.
