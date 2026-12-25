import test from 'node:test';
import assert from 'node:assert/strict';
import {keepNote,savingRisk} from '../src/core/keep-note.js';

const iphone='Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) ',mac='Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) ',droid='Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) ',win='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36';
test('Clankbox 1.1 · only Safari and the browsers inside two apps are told that saved songs can go missing',()=>{
 // An iPad calls itself a Mac.
 for(const agent of [iphone+'Version/18.5 Mobile/15E148 Safari/604.1',mac+'Version/18.5 Safari/605.1.15'])assert.equal(savingRisk(agent),'safari',agent);
 for(const agent of [iphone+'Mobile/15E148 Instagram 390.0.0.28.85 (iPhone15,2; iOS 18_5)',droid+'Version/4.0 Chrome/143.0.0.0 Mobile Safari/537.36 Instagram 390.0.0.43.81 Android',iphone+'Mobile/15E148 musical_ly_40.1.0 JsSdk/2.0 BytedanceWebview/d8a21c6',droid+'Version/4.0 Chrome/143.0.0.0 Mobile Safari/537.36 trill_400103 BytedanceWebview/d8a21c6'])assert.equal(savingRisk(agent),'inside',agent);
 for(const agent of [win,win+' Edg/143.0.0.0','Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:146.0) Gecko/20100101 Firefox/146.0',mac.replace('605.1.15','537.36')+'Chrome/143.0.0.0 Safari/537.36',droid+'Chrome/143.0.0.0 Mobile Safari/537.36',iphone+'CriOS/143.0.0.0 Mobile/15E148 Safari/604.1',iphone+'FxiOS/146.0 Mobile/15E148 Safari/605.1.15',''])assert.equal(savingRisk(agent),'',agent);
});
test('Clankbox 1.1 · the note offers no link for a song that a link cannot hold',()=>{
 assert.equal(keepNote('safari',true),'Safari can delete songs you don’t open for a week. Keep a copy: Copy link or Save to file.');
 assert.equal(keepNote('safari',false),'Safari can delete songs you don’t open for a week. Keep a copy: Save to file.');
 assert.match(keepNote('inside',true),/^Songs saved here may not show up in your normal browser\./);assert.equal(keepNote('',true),'');
});
