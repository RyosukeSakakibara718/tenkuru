import test from 'node:test';
import assert from 'node:assert/strict';
import { sharedToken, validateShared, shareHome } from '../src/shared-link.js';
import { parseImport, mergeLibraries, newDeck, emptyLibrary } from '../src/model.js';
const token = 'aBcd_012-4567Xyz';
test('共有URLは64文字で、外部ホストや認証情報を受け付けない', () => {
  assert.equal(sharedToken(shareHome+'#'+token), token);
  assert.equal((shareHome+'#'+token).length,64);
  for(const value of ['https://evil.test/#'+token,shareHome+'#route={}',shareHome+'#tiny','https://user@ryosukesakakibara718.github.io/tenkuru/#'+token,shareHome+'other#'+token]) assert.equal(sharedToken(value),null);
});
test('共有デッキの取り込みで既存デッキを残し、新規デッキは非公開', async () => {
  const data={title:'共有デッキ',cards:{deck:[{name:'ブラック・マジシャン',count:3}],extra:[],side:[]}};
  const payload=validateShared({kind:'deck',data});
  const library=parseImport(JSON.stringify(payload.data));
  const existing={...emptyLibrary(),decks:[newDeck('元のデッキ')]};
  const merged=await mergeLibraries(library,existing);
  assert.equal(merged.decks.length,2);assert.equal(library.decks[0].visibility,'private');assert.equal(library.decks[0].recipe.cards.deck[0].count,3);
});
test('展開とパーツの入れ子の処理・条件を共有の内容として保持', () => {
  for(const kind of ['route','part']){
    const data={title:'共有展開',hand:[{name:'任意のカード',any:true}],steps:[{type:'activate',effects:[{type:'destroy',cards:['a','b']}]}],...(kind==='part'?{part:{requirements:[{level:1}]}}:{})};
    assert.deepEqual(validateShared({kind,data}).data,data);
    assert.deepEqual(parseImport(JSON.stringify(data)).routes[0].definition,data);
  }
});
test('無効・巨大な共有内容を取り込まない', () => {
  for(const value of [null,{}, {kind:'bad',data:{title:'x'}}, {kind:'route',data:{title:'x',steps:[]}}, {kind:'deck',data:{title:'',cards:{}}}, {kind:'deck',data:{title:'x',cards:{},memo:'x'.repeat(524288)}}]) assert.throws(()=>validateShared(value));
});
test('従来の長い展開URLも取り込める', () => {
  const data={title:'旧リンク',hand:[],steps:[]};
  const url='https://tenkai-note.vala-0718.chatgpt.site/#route='+encodeURIComponent(JSON.stringify(data));
  assert.equal(parseImport(url).routes[0].title,'旧リンク');
});
