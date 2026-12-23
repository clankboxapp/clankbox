// The descriptor of every plugin folder, by ID. Node reads the folders here.
// The build replaces this file with plain imports, see find.js.
import {pluginIds} from './find.js';

export const folders={};
for(const id of pluginIds())folders[id]=(await import('./'+id+'/plugin.js')).default;
