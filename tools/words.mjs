// Turns the messages of esbuild, Node and the browsers into sentences for somebody who writes a little JavaScript.
const say=[
 [/^Unexpected end of file/,()=>'The file ends too early. A bracket } or ) is missing somewhere above.'],
 [/^Unterminated (string|template) literal/,()=>'A text begins here and never ends. Its closing quotation mark is missing.'],
 [/^Expected (.+?) but found (.+)$/,m=>'There should be '+m[1].replace(/^identifier$/,'a name')+' before '+m[2].replace(/^end of file$/,'the end of the file')+'.'],
 [/^Unexpected (".+")$/,m=>m[1]+' does not belong here. Look just before it for a missing comma, bracket or quotation mark.'],
 [/^Could not resolve (".+")/,m=>'There is no file '+m[1]+'. Check the path and the spelling.'],
 [/^No matching export in "(.+)" for import (".+")/,m=>'The file '+m[1]+' has nothing called '+m[2]+'. Check the spelling.'],
 [/^The requested module '(.+)' does not provide an export named '(.+)'/,m=>'The file '+m[1]+' has nothing called "'+m[2]+'". Check the spelling.'],
 [/^The symbol (".+") has already been declared/,m=>m[1]+' is there twice. Give one of them another name.'],
 [/^(?:Can't find variable: (\S+)|(\S+) is not defined)$/,m=>'"'+(m[1]??m[2])+'" is not known here. Check the spelling, or import it at the top of the file.'],
 [/^Cannot access '(.+)' before initialization/,m=>'"'+m[1]+'" is used before the line that makes it.'],
 [/^Cannot read properties of (undefined|null) \(reading '(.+)'\)/,m=>'What stands before ".'+m[2]+'" does not exist. Check its spelling.'],
 [/^(?:can't access property "(.+?)", )?(.+) is (undefined|null)$/,m=>'"'+m[2]+'" does not exist. Check its spelling.'],
 [/^(.+) is not a function$/,m=>'"'+m[1]+'" cannot be called, because it is not a function. Check its spelling.'],
 [/^(.+) is not a constructor$/,m=>'"new '+m[1]+'" does not work, because it is not a class. Check its spelling.'],
 [/^(?:Assignment to constant variable|invalid assignment to const .+|Cannot assign to (".+") because it is a constant)/,()=>'A value made with const never changes. Make it with let.'],
 [/non-finite|not a finite floating-point/i,()=>'The sound got a value that is not a number. Check the calculation in this line, and the names after "c.".'],
 [/exponentialRampToValueAtTime.*(?:0|should not)|value should not be.*0/i,()=>'An exponential ramp cannot go to 0. Use .0001, or linearRampToValueAtTime.'],
 [/'(start|stop)' on 'AudioScheduledSourceNode'.*cannot call start more than once/i,()=>'A sound source starts only once. Make a new one for every note.']
];
export function plain(text){
 text=text.replace(/^(?:Uncaught )?(?:\w*Error|\w*Exception): /,'').split('\n')[0];
 for(const [pattern,words] of say){const m=pattern.exec(text);if(m)return words(m);}
 return /[.!?]$/.test(text)?text:text+'.';
}
// A problem is {file,line,text,code}. `file` and `line` may be missing.
export function lines(problem){
 const {file,line,text,code}=problem;
 return [...(file?[file+(line?', line '+line:'')]:[]),...(code?['  '+code.trim()]:[]),text];
}
