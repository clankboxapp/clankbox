// Project topology. Strip 0 is Master, followed by inserts then returns.
export const MASTER=0, FIRST_INSERT=1, INSERTS=16, RETURNS=4;
export const LAST_INSERT=FIRST_INSERT+INSERTS-1, FIRST_RETURN=LAST_INSERT+1;
export const LAST_STRIP=LAST_INSERT+RETURNS, STRIPS=LAST_STRIP+1;
export const SENDS=RETURNS, SLOTS=6, TRACKS=16;
export const MACROS=4, MAPPINGS=8, POINTS_MIN=2, POINTS_MAX=256;
export const PATTERN_LENGTHS=Object.freeze([8,16,32,64,128,256]), DEFAULT_STEPS=16;
export const MAX_STEPS=PATTERN_LENGTHS.at(-1), SONG_LIMIT=1000000, PAINT_LIMIT=256;
export const ID_LIMIT=Number.MAX_SAFE_INTEGER-1000000, MAX_DEPTH=25;
export const TEMPO_MIN=40, TEMPO_MAX=300, SIGNATURE_MAX=16;
export const DENOMINATORS=Object.freeze([2,4,8,16]), WHOLE_STEPS=16;
export const STEP_TIME=60/(WHOLE_STEPS/4), CLIP_MIN_RATE=.5, CLIP_MAX_RATE=2;
export const MASTER_LEVEL=.8;
export const CHANNEL_GAIN=1.25, STRIP_GAIN=1.6, CRUSHER_BITS=16, CRUSHER_HOLD=64;
export const NOISE_BUFFERS=4, LEGACY_NOISE_CACHE=16, PHASE_STEPS=16, MAX_PARTIALS=2047, WAVE_TABLES=96;
export const VOICES=64, POLY_MIN=2, POLY_MAX=24, UNISON=5;
export const MIDI_KEYS=128, MIDI_MAX=MIDI_KEYS-1, OCTAVE_MIN=-1, OCTAVE_MAX=8;
export const CYCLE=1024, CYCLE_SOURCE=8192;
// Quiet frames that count as silence around a sound, and how quiet they are
// beside its loudest one. A shorter flat start belongs to the shape.
export const CYCLE_SILENCE=1200, CYCLE_FLOOR=.001;
export const PADS=32, PAD_BANK=16, PAD_LAYERS=16;
export const ZONES=128, GATE_STEPS=256, STEP_KEY=60, STEP_RANGE=24, CHOKES=16, SAMPLE_RATE_FACTOR=1024;
export const TEXT=1024, TARGET_KEY=128, PRESET_NAME=48, MACRO_NAME=48;
export const EDIT_NAME=40, TRACK_NAME=60, PROJECT_NAME=90, FILE_NAME=120, SAMPLE_NAME=180;
export const MiB=1024*1024, HISTORY_COUNT=128, HISTORY_BYTES=40*MiB, ENTRY_BYTES=128;
export const CACHE_BYTES=48*MiB, CACHE_ITEMS=8, MANIFEST_BYTES=64*MiB, MIME_LENGTH=256;
// A song file with sounds: its size, the sounds in it, and what they may take in memory.
export const SONG_FILE=512*MiB, SONG_SOUNDS=1024, SONG_DECODED=2048*MiB;
// A song in a link: its characters, its bytes once unpacked, and the pieces it unpacks in.
// Above LINK_NOTE characters some chats cut a message.
export const LINK_LENGTH=200000, LINK_BYTES=32*MiB, LINK_PIECE=1024, LINK_NOTE=2000;
// A short link: the largest locked song that the website keeps, and how many milliseconds storing and fetching may take.
export const SHORT_PACKET=100*1024, SHORT_STORE=6000, SHORT_FETCH=15000;
// From the phone to the computer: how long sending may take, and how often the waiting computer says that it is there.
export const MEET_SEND=20000, MEET_BEAT=30000;
export const THUMBNAIL=256, FFT_SIZE=2048, BINS=FFT_SIZE/2;
export const EXPORT_WARNING_MIB=512, PCM_FRAMES=32768, RENDER_SECONDS=.25, ZIP_PIECE=4*1024*1024, STEMS_AT_ONCE=4;
// The end an export finds by itself: at most this long, silent below -80 dB, and a moment after the last sound.
export const TAIL_SECONDS=12, TAIL_SILENCE=1e-4, TAIL_MOMENT=.1;
// Silence a new compressor of the browser gets live, enough for the longest release.
export const SETTLE_SECONDS=1, TIME_NUDGE=1e-10, FADE_GAP=1e-8;
// About one sample. Firefox compares times in whole samples, so anything closer counts as the same moment.
export const LIVE_GAP=3e-5;
export const FINISHER_LOOKAHEAD=4, KEY_DELAY=.1;
export const QUANTUM=128, RENDER_MARGIN=2*QUANTUM, AUTOMATION_SEGMENTS=64;
export const TAG_INPUT=512, TAP_COUNT=7, BACKUP_INTERVAL=30*86400000, NOTICE_REST=7*86400000;
export const EQ_BINS=240, WAVE_ZOOM=64, MIN_NOTE=1/48;
// How long a step holds an instrument that has no step length of its own.
export const STEP_HOLD=.48;
// Wait this long after a render for a processor's error event.
export const FAULT_WAIT=50;
// How often a second tab looks whether the first is gone.
export const TAB_CHECK_MS=1000;
// How often the arpeggiator looks at held keys. It plans them as far ahead as the song.
export const ARP_TICK_MS=15;
export const AUTOSAVE_MS=30000, FIRST_COPY_MS=100, TICK_MS=25, LOOKAHEAD_MIN=.1, LOOKAHEAD_PHONE=.2, LOOKAHEAD_MAX=.25;
// A MIDI file: its size, the notes and parts that are read, the steps of the Timeline it may fill,
// and the characters its song may take when saved, so that Undo keeps at least two steps. So many
// notes may ring on one key before the oldest ends.
export const MIDI_FILE=4*MiB, MIDI_READ=200000, MIDI_PARTS=128, MIDI_STEPS=32768, MIDI_SONG=8000000, MIDI_RINGING=8;
// How finely an exported song counts a quarter note.
export const MIDI_TICKS=960;
