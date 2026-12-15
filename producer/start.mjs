import '../tools/local.mjs';
import {spawn} from 'node:child_process';
const task=spawn(process.execPath,['producer/run.mjs','--watch'],{stdio:'inherit'});
task.on('exit',code=>process.exit(code||0));
process.on('exit',()=>task.kill());
