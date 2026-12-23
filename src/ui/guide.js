import {GUIDE_ADDRESS} from '../environment.js';
import {toast} from './dom.js';

// Clankbox itself never asks the network for anything. This opens a tab, and only on a click.
export function openGuide(part=''){
 if(navigator.onLine===false){toast('The full guide needs the internet. The basics are here in Help.');return;}
 window.open(GUIDE_ADDRESS+part,'_blank','noopener,noreferrer');
}
