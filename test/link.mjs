// Turns a song file into a link that opens it in Clankbox, and back.
//   node test/link.mjs "My song.json"                 prints the link
//   node test/link.mjs "https://…/#song=1.…" song.json   writes the song of a link to a new file
//   node test/link.mjs link.txt song.json              the same, with the link in a text file
// A .clankbox file holds sounds, which no link can carry. Save the song as Song only first.
import {existsSync,readFileSync,writeFileSync} from 'node:fs';
import {isSongLink,makeLink,readLink} from '../src/core/song-link.js';
import {readDocument} from '../src/core/validation.js';

const [from,to]=process.argv.slice(2);
try{
 if(!from)throw Error('Name a song file, or a link and a new file.');
 const text=(isSongLink(from)?from:readFileSync(from,'utf8')).trim();
 if(isSongLink(text)){
  if(!to)throw Error('Name the file to write.');
  if(existsSync(to))throw Error(to+' is there already.');
  const doc=await readLink(text);writeFileSync(to,JSON.stringify(doc));console.log(doc.name+' → '+to);
 }else{
  if(text.startsWith('CLANKSG1'))throw Error('This file holds sounds, which no link can carry. Save the song as Song only first.');
  const link=await makeLink(readDocument(text));console.log(link);
  console.error(link.length+' characters'+(link.length>2000?'. Some chats cut messages above 2,000.':''));
 }
}catch(error){console.error(error.message);process.exitCode=1;}
