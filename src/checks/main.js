// Entry of the test page: the whole app, then the checks. The build cuts this
// file and everything it alone needs out of the page that ships.
import '../main.js';
import {testHost} from '../environment.js';
import captureSource from './capture.worklet.js';
import {brokenTwins} from './broken.js';
import {runTestMode,seedTestStorage} from './in-page.js';
import {usabilityChecks} from './usability.js';
import {oscillatorChecks} from './oscillators.js';
import {dynamicsChecks} from './dynamics.js';
import {effectChecks} from './effects.js';
import {readoutChecks} from './readouts.js';
import {rawChecks} from './raw.js';
import {referenceChecks} from './reference.js';
import {hexaChecks} from './hexa.js';
import {padChecks} from './pads.js';
import {protectChecks} from './protect.js';
import {trustChecks} from './trust.js';
import {repeatChecks} from './repeat.js';
import {cleanupChecks} from './cleanup.js';
import {reviewChecks} from './review.js';
import {smallFixChecks} from './small-fixes.js';
import {pluginChecks} from './every-plugin.js';
import {stepsOrNotesChecks} from './steps-or-notes.js';
import {smallThingsChecks} from './small-things.js';
import {soundFixChecks} from './sound-fixes.js';
import {renameChecks} from './rename.js';
import {wrongSoundChecks} from './wrong-sound.js';
import {lostWorkChecks} from './lost-work.js';
import {silentRackChecks} from './silent-rack.js';
import {songFormatChecks} from './song-format.js';
import {beforeLockChecks} from './before-lock.js';
import {lookChecks} from './look.js';
import {windowChecks} from './windows.js';
import {readyToLockChecks} from './ready-to-lock.js';
import {sameStartChecks} from './same-start.js';
import {readyToTestChecks} from './ready-to-test.js';
import {songChecks} from './songs.js';
import {firstSongChecks} from './first-song.js';
import {songFileChecks} from './song-file.js';
import {problemChecks} from './problems.js';
import {releaseChecks} from './release.js';
import {firstTimerChecks} from './first-timer.js';
import {firstUpdateChecks} from './first-update.js';
import {secondUpdateChecks} from './second-update.js';
import {shareChecks} from './share.js';
import {phoneChecks} from './phone.js';
import {panelChecks} from './panels.js';
import {themeChecks} from './themes.js';
import {lastDetailChecks} from './last-details.js';
import {smoothChecks} from './smooth.js';
import {automationJumpChecks} from './automation-jumps.js';

// New files of checks are added here and nowhere else.
const suites=[usabilityChecks,oscillatorChecks,dynamicsChecks,effectChecks,readoutChecks,rawChecks,
 referenceChecks,hexaChecks,padChecks,protectChecks,trustChecks,repeatChecks,cleanupChecks,reviewChecks,smallFixChecks,songFileChecks,problemChecks,releaseChecks,firstTimerChecks,firstUpdateChecks,secondUpdateChecks,shareChecks,phoneChecks,pluginChecks,stepsOrNotesChecks,smallThingsChecks,soundFixChecks,renameChecks,wrongSoundChecks,lostWorkChecks,silentRackChecks,songFormatChecks,beforeLockChecks,lookChecks,windowChecks,readyToLockChecks,sameStartChecks,readyToTestChecks,panelChecks,themeChecks,lastDetailChecks,smoothChecks,automationJumpChecks,firstSongChecks,songChecks];
testHost.seed=seedTestStorage;
testHost.worklet=source=>brokenTwins+source+captureSource;
runTestMode(suites);
