# Clankbox

**A free music studio in your browser.** Build sounds with Triple Osc and Hexa Synth, in a studio dressed as a vending machine at a rave.

No account. Works offline. Nothing locked.

![A pink vending machine playing a house beat, with one can for each instrument](images/machine.gif)

**[Open Clankbox](https://clankbox.app)** or download `Clankbox.html` and double-click it. The whole studio is that one file, and it works without the internet.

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
- **More instruments:** FM Duo, Advanced Synth, a sampler, 32 drum pads, 13 built-in drum sounds and two drum kits.
- **Effects:** EQ, compressor, limiter, reverb, delay, chorus, distortion and more.
- **Stutter** repeats, reverses, scratches or chops a sound, in time with the song.
- **Recording** from your microphone, and WAV export, as one file or one for each channel.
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
- It works on a phone too, with three simple pages. We've tried it on one Android phone, and for a few minutes on a real iPhone.
- The app works without the internet. Short song links need it, both to make and to open one, and so does sending a song from your phone to your computer.
- Use Chrome, Edge or Firefox. Opening a link, the phone screens and saving were tested in WebKit, the engine inside Safari, but not on a real Mac.
- It can't load VST plugins.
- Nobody has tested it with a MIDI keyboard yet.
- Songs are kept in your browser, and clearing your browser data deletes them. Safari can delete songs that are saved in the browser if you don't open Clankbox for a week. Use **Save to file** to keep them.
- If a song uses sounds you imported or recorded, choose **Song with sounds** when you save it to a file. That file includes them.

## How it was made

Clankbox started as a way to try out some AI tools, and it grew into a whole studio. It's vibe coded: AI writes the code, and I decide what it should do, test it and pick what stays. I make it for fun, and it's free for everyone.

It doesn't write music for you. The songs you make are yours, and you can sell them. If you import someone else's sounds, check their licence.

## Use it however you like

Clankbox is under the [MIT licence](LICENSE). Copy it, change it, share it or build something new from it.

If you want more like this, try [openDAW](https://github.com/andremichelle/openDAW), [BeepBox](https://github.com/johnnesky/beepbox) or [LMMS](https://github.com/LMMS/lmms).
