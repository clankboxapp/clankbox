# Clankbox

**A free music studio in your browser.** Build sounds with Triple Osc and Hexa Synth, in a studio dressed as a vending machine at a rave.

No account. Works offline. Nothing locked.

![A pink vending machine playing a house beat, with one can for each instrument](images/machine.gif)

**[Open the studio](https://clankbox.app/studio/)** · **[Download Clankbox 2.0](https://github.com/clankboxapp/clankbox/releases/latest/download/Clankbox.html)** · [What's new](https://github.com/clankboxapp/clankbox/releases/latest)

The whole studio is that one file. Double-click it, and it works without the internet.

**Free sounds:** [First Drop](https://clankbox.app/sounds/first-drop/), 36 sounds for any song. No sign-up.

<sub>SHA-256 of `Clankbox.html` 2.0: `6f496e4b8b37a90f73aad5621bb53cca8019668fbae9daa21f6062195754535a`</sub>

![The studio, with the Beat Grid above the Piano Roll](images/studio.png)

## What's inside

- **Triple Osc** mixes three waves into one sound. **Hexa Synth** has six parts that bend each other's tone, for bells, basses and pads.
- **Beat Grid** with 8 to 256 steps. Each step has its own volume, pitch and chance of playing.
- **Steps or notes.** In each pattern, an instrument plays steps on the Beat Grid or notes you draw in the Piano Roll.
- **Piano Roll** with scales, chords, and a button that loosens stiff timing. It can also show one instrument over the whole song.
- **Arpeggiator** for every instrument. Hold a chord, and it plays note after note.
- **Timeline** for arranging patterns and recordings, and drawing changes over time.
- **Mixer** with 16 inserts, 4 sends and 6 effect slots on each.
- **Wave Synth** moves through wave tables. Drag an LFO onto a knob, and the knob moves by itself.
- **Acid Bass** plays one line that slides and squelches, and rolls a new one in the key of your song.
- **Plucked Strings** plays guitar, harp, thumb piano and muted bass without a single recording. Pull the string in the picture and let go.
- **Grain Cloud** turns any sound, also your own voice, into a cloud you can play.
- **Plugins by other people.** Open free ones in the WebCLAP format from a file (`.wclap.tar.gz`). A song names its plugins and never brings one along.
- **More instruments:** FM Duo, Advanced Synth, a sampler, 32 drum pads, 13 built-in drum sounds and two drum kits.
- **Effects:** EQ, compressor, multiband compressor, limiter, reverb, delay, chorus, distortion and more.
- **Vocoder.** Record a sentence, and a synth says it on the chords of your song.
- **Stutter** repeats, reverses, scratches or chops a sound, in time with the song.
- **Voice.** Sing along with your song, keep several takes and choose the best. **Tune** puts you in key, or turns you into a robot.
- **Chop and Stretch.** Cut a loop onto drum pads, or fit it to the tempo of your song at the same pitch.
- **WAV export**, as one file or one for each channel.
- **A song in a link.** Send it to a friend, and one tap opens it.
- **On your phone.** Hold it sideways for three simple pages: Drums, Melody and Song. Start an idea there and finish it on a computer.
- **MIDI files** in and out.
- **Eight looks**, from bright and loud to Studio, the calm one.
- **Your own plugin in five minutes.** `npm run new` makes an instrument, a drum or an effect that already works, and you change it from there.

<details>
<summary>More pictures</summary>

![The Timeline](images/timeline.png)
![The Mixer](images/mixer.png)
![The Drums page on a phone, held sideways](images/phone.png)

</details>

## Good to know

- It's new, and it has bugs. [Tell me about them](../../issues/new/choose).
- The app works without the internet. Short song links need it, both to make and to open one, and so does sending a song from your phone to your computer.
- Use Chrome, Edge or Firefox. It works on a phone too, with three simple pages.
- It opens free plugins in the WebCLAP format. It can't load VST plugins.
- Songs are kept in your browser, and clearing your browser data deletes them. Safari can delete songs that are saved in the browser if you don't open Clankbox for a week. Use **Save to file** to keep them.
- If a song uses sounds you imported or recorded, choose **Song with sounds** when you save it to a file. That file includes them.

### Where it was tested

| Where | How |
|---|---|
| Chrome, Edge and Firefox on Windows | Automatic tests before every release |
| One Android phone, a Samsung | Tried by hand, but not the new **Tune** |
| A real iPhone | Tried by hand, for a few minutes, without **Voice** |
| WebKit, the engine inside Safari | Automatic tests of the phone pages only, without sound. **Voice** and **Tune** were not tested there |
| A real Mac, in Safari | One person made beats with it for 20 to 30 minutes, before 2.0 |
| A real MIDI keyboard | Not tried yet, only a simulated one |
| Linux | It works on Arch, by the way. |

Something doesn't work on yours? [Tell me](../../issues/new/choose).

Tried it on something that's missing here? Tell me too, also when everything worked. I'll add it, with your name if you like.

## How it was made

Clankbox started as a way to try out some AI tools, and it grew into a whole studio. It's vibe coded: AI writes the code, and I decide what it should do, test it and pick what stays. I make it for fun, and it's free for everyone.

It doesn't write music for you. The songs you make are yours, and you can sell them. If you import someone else's sounds, check their licence.

## Use it however you like

Clankbox is under the [MIT licence](LICENSE). Copy it, change it, share it or build something new from it.

If you want more like this, try [openDAW](https://github.com/andremichelle/openDAW), [BeepBox](https://github.com/johnnesky/beepbox) or [LMMS](https://github.com/LMMS/lmms).
