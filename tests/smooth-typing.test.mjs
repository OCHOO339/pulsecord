import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';

test('smooth caret remains animated in performance mode, respects system motion settings and leaves text untouched',{timeout:60000},async()=>{
    const require=createRequire(import.meta.url),env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
    const {stdout}=await promisify(execFile)(require('electron'),['tests/smooth-typing.cjs'],{env,windowsHide:true,timeout:55000,maxBuffer:1024*1024});
    const result=JSON.parse(stdout.trim());
    assert.equal(result.transition,true);assert.equal(result.contentPreserved,true);
    assert.equal(result.noUnrelatedFrames,true);assert.equal(result.reducedMotion,true);assert.equal(result.explicitOverride,true);assert.equal(result.cleanup,true);
});
