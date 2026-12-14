import {MongoMemoryReplSet} from 'mongodb-memory-server';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
const repl=await MongoMemoryReplSet.create({binary:{version:process.env.MONGOMS_VERSION||'7.0.28'},replSet:{count:1,storageEngine:'wiredTiger'},instanceOpts:[{args:[...(process.platform==='win32'?[]:['--nounixsocket']),'--setParameter','diagnosticDataCollectionEnabled=false']}]});
console.log('Temporary MongoDB replica set started for isolated testing.');
try{
 const cmd=process.platform==='win32'?'npm.cmd':'npm';
 const child=spawn(cmd,['run','test:integration'],{stdio:'inherit',env:{...process.env,MONGODB_TEST_URI:repl.getUri()},shell:process.platform==='win32'});
 const [code]=await once(child,'exit');process.exitCode=code??1;
}finally{await repl.stop()}
