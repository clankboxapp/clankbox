// The sounds of Wave Synth. A new one goes to the end, and no name changes: songs keep the name of theirs.
const to=(from,target,amount)=>({from,to:target,amount});
const sine=[[0,0,.22],[.25,1,-.22],[.5,0,.22],[.75,-1,-.22]],triangle=[[0,-1,0],[.5,1,0]],pump=[[0,-1,.6],[.6,1,0],[1,1,0]],fall=[[0,1,.8],[1,-1,0]];
const gallop=[[0,1,.4],[.25,-1,0],[.25,.4,.4],[.5,-1,0],[.5,1,.4],[1,-1,0]],steps=[[0,1,0],[.25,1,0],[.25,-.2,0],[.5,-.2,0],[.5,.5,0],[.75,.5,0],[.75,-1,0],[1,-1,0]];
const chew=[[0,-1,.3],[.2,.9,-.3],[.45,-.5,.3],[.7,1,-.5],[1,-1,0]];
export const presets={
 // Basses
 'Warehouse Growl':{vol:0.65,aTable:'Growl',aPos:.35,aVoices:3,aDetune:.12,aSemi:-12,f1Kind:'Low 24',f1Cut:900,f1Res:.35,f1Drive:.45,subOn:'On',subLevel:.45,l1Shape:chew,l1Rate:'1/4',links:[to('l1','aPos',.32),to('l1','f1Cut',.22)],mono:'On',e1R:.09},
 'Rubber Talk':{vol:0.82,aTable:'Vowels',aPos:.5,aSemi:-12,f1Kind:'Low 12',f1Cut:2600,f1Res:.2,f1Drive:.35,subOn:'On',subLevel:.4,l1Shape:triangle,l1Rate:'1/8',links:[to('l1','aPos',.5)],mono:'On',glide:.04,e1R:.08},
 'Two Saws Low':{vol:0.65,aPos:.667,aSemi:-12,aDetune:.18,aVoices:2,bOn:'On',bPos:.667,bSemi:-12,bFine:9,bVoices:2,f1Cut:700,f1Res:.12,f1Drive:.3,subOn:'On',subLevel:.35,l1Shape:sine,l1Rate:'2 bars',links:[to('l1','f1Cut',.18)],e1R:.12},
 'Basement Sub':{vol:0.81,aPos:.12,aSemi:-12,aLevel:.55,f1Cut:420,f1Drive:.2,subOn:'On',subOct:-1,subLevel:.75,e1A:.006,e1S:1,e1R:.1,mono:'On',glide:.05},
 'Knock Bass':{vol:1,aTable:'Fold',aPos:.1,aSemi:-12,f1Cut:700,f1Res:.1,f1Drive:.3,subOn:'On',subLevel:.5,e1A:.001,e1D:.5,e1S:.25,e1R:.08,e2D:.09,links:[to('e2','aPos',.55),to('e2','f1Cut',.3)]},
 'Gravel Road':{vol:1,aTable:'Throat',aPos:.2,aSemi:-12,aVoices:2,aDetune:.1,f1Kind:'Low 24',f1Cut:1500,f1Res:.3,f1Drive:.7,noiseLevel:.05,noiseTone:.6,subOn:'On',subLevel:.4,l1Shape:gallop,l1Rate:'1/2',links:[to('l1','aPos',.4),to('l1','f1Cut',.12)],mono:'On'},
 'Wobble Machine':{vol:0.83,aPos:.8,aSemi:-12,aVoices:3,aDetune:.14,bOn:'On',bTable:'Hollow',bPos:.5,bSemi:-12,bLevel:.4,f1Cut:420,f1Res:.42,f1Drive:.4,subOn:'On',subLevel:.45,l1Shape:sine,l1Rate:'1/8 T',links:[to('l1','f1Cut',.3)],mono:'On'},
 // Leads
 'Night Bus Lead':{vol:0.74,aTable:'Sync',aPos:.35,aVoices:2,aDetune:.12,f1Cut:5200,f1Res:.15,f1Drive:.15,e1R:.16,e2D:.5,links:[to('e2','aPos',.4),to('l3','aFine',.1)],l3Sync:'Off',l3Hz:5.4,mono:'On',glide:.06},
 'Tin Whistle Boy':{vol:0.99,aPos:.2,aVoices:1,noiseLevel:.03,noiseTone:.8,f1Cut:4800,e1A:.03,e1R:.14,links:[to('l3','aFine',.14)],l3Sync:'Off',l3Hz:5.1,l3Start:'Each note',mono:'On',glide:.05},
 'Square Dance':{vol:0.87,aPos:1,aVoices:3,aDetune:.1,f1Cut:3600,f1Res:.2,e1D:.3,e1S:.6,e1R:.1,links:[to('e2','f1Cut',.15)]},
 'Angry Mosquito':{vol:0.67,aTable:'Comb',aPos:.4,aVoices:4,aDetune:.2,f1Kind:'High 12',f1Cut:320,f1Res:.1,f1Drive:.35,links:[to('l3','aPos',.3)],l3Rate:'1/4',e1R:.12,mono:'On',glide:.04},
 'Glass Cutter':{vol:0.48,aTable:'Glass',aPos:.8,aVoices:2,aDetune:.08,bOn:'On',bPos:.667,bLevel:.3,bVoices:3,f1Cut:8000,f1Drive:.2,e1D:.6,e1S:.6,e1R:.2,links:[to('e2','aPos',-.4)]},
 // Plucks
 'Rain On Tin':{vol:0.86,aTable:'Glass',aPos:.35,f1Cut:5200,e1D:.45,e1S:0,e1R:.35,e2D:.18,velVol:.8,links:[to('e2','aPos',.35),to('vel','f1Cut',.12)]},
 'Window Pluck':{vol:0.9,aPos:.667,aVoices:5,aDetune:.24,f1Cut:900,f1Res:.2,e1D:.32,e1S:0,e1R:.22,e2D:.16,links:[to('e2','f1Cut',.45)]},
 'Wood Block Tune':{vol:1,aPos:.1,bOn:'On',bTable:'Hollow',bPos:.3,bLevel:.3,f1Cut:1600,f1Res:.35,e1A:.001,e1D:.16,e1S:0,e1R:.1,e2D:.05,links:[to('e2','f1Cut',.3),to('e2','aSemi',.12)]},
 'Broken Music Box':{vol:0.86,aTable:'Broken',aPos:.3,aSemi:12,aVoices:2,aDetune:.12,f1Cut:4200,e1D:.8,e1S:0,e1R:.6,links:[to('rand','aPos',.3),to('rand','aFine',.08)]},
 // Pads
 'Slow Morning':{vol:0.51,aTable:'Bright to dark',aPos:.55,aVoices:6,aDetune:.24,aSpread:1,bOn:'On',bPos:.33,bSemi:-12,bVoices:3,bLevel:.4,f1Cut:2600,e1A:.8,e1D:1,e1S:.85,e1R:1.6,l1Shape:sine,l1Rate:'4 bars',links:[to('l1','aPos',.18),to('l1','f1Cut',.08)]},
 'Cathedral Dust':{vol:0.49,aTable:'Vowels',aPos:.25,aVoices:7,aDetune:.28,aSpread:1,noiseLevel:.035,noiseTone:.7,f1Cut:3800,f2On:'On',f2Cut:160,e1A:1.1,e1S:.9,e1R:2.2,l1Shape:triangle,l1Rate:'4 bars',links:[to('l1','aPos',.25)]},
 'Pumping Clouds':{vol:0.33,aPos:.667,aVoices:7,aDetune:.28,aSpread:1,f1Cut:3200,f1Res:.1,f2On:'On',f2Cut:200,e1A:.05,e1S:.95,e1R:.5,l1Shape:pump,l1Rate:'1/4',links:[to('l1','vol',0.16),to('l1','f1Cut',.1)]},
 'Old Projector':{vol:0.62,aTable:'Hollow',aPos:.6,aVoices:3,aDetune:.15,noiseLevel:.05,noiseTone:.5,f1Cut:1700,e1A:.4,e1S:.85,e1R:1,l1Sync:'Off',l1Hz:.7,l2Sync:'Off',l2Hz:6.3,links:[to('l1','aFine',.12),to('l2','aFine',.03),to('l2','vol',0.04)]},
 'String Machine':{vol:0.43,aPos:.667,aVoices:5,aDetune:.22,aSpread:.8,bOn:'On',bPos:.667,bSemi:12,bVoices:4,bLevel:.4,f1Cut:4200,f2On:'On',f2Cut:260,e1A:.25,e1S:.9,e1R:.7},
 // Rhythm, keys and odd ones
 'Falling Stairs':{vol:0.75,aTable:'Steps',aPos:.5,aVoices:2,aDetune:.1,f1Cut:3600,f1Res:.25,e1S:.8,e1R:.12,l1Shape:fall,l1Rate:'1/8',links:[to('l1','aPos',.4),to('l1','f1Cut',.2)]},
 'Sunday Organ':{vol:0.53,aTable:'Organ',aPos:.45,aPhase:0,bOn:'On',bTable:'Organ',bPos:.2,bSemi:12,bLevel:.25,f1Cut:6500,e1A:.004,e1S:1,e1R:.06,l3Sync:'Off',l3Hz:6.2,links:[to('l3','aFine',.05),to('l3','aPan',.25)]},
 'Soft Hammer':{vol:0.85,aTable:'Fold',aPos:.05,bOn:'On',bPos:0,bSemi:12,bLevel:.25,f1Cut:3200,e1A:.002,e1D:1.4,e1S:.1,e1R:.3,e2D:.35,velVol:.8,links:[to('e2','aPos',.16),to('vel','aPos',.12)]},
 'Robot Lunch':{vol:1,aTable:'Throat',aPos:.4,aVoices:1,f1Kind:'Band',f1Cut:1300,f1Res:.35,f1Drive:.4,e1S:.9,e1R:.07,l1Shape:steps,l1Rate:'1/2',l2Shape:gallop,l2Rate:'1/4',links:[to('l1','aPos',.5),to('l2','f1Cut',.2)],mono:'On'},
 'Wind Tunnel':{vol:1,aOn:'Off',noiseLevel:.6,noiseTone:.9,f1Kind:'Band',f1Cut:900,f1Res:.62,e1A:.3,e1S:1,e1R:.8,l1Shape:sine,l1Rate:'2 bars',links:[to('l1','f1Cut',.2)]},
 'Rise And Hold':{vol:0.46,aPos:.667,aVoices:7,aDetune:.3,noiseLevel:.12,f1Cut:300,f1Res:.3,e1A:.02,e1S:1,e1R:.3,e3A:4,e3D:1,e3S:1,links:[to('e3','f1Cut',.6),to('e3','aSemi',.5)]}
};
