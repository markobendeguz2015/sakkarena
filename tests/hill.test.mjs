import test from 'node:test'
import assert from 'node:assert/strict'
import { Match } from '../src/game.js'
import { analyze, accuracy } from '../src/analysis.js'
import { hillChoices, reachesHill } from '../src/academy.js'

for (const [winner,line] of [['w','e4 a6 Ke2 a5 Ke3 a4 Kd4'],['b','a3 e5 a4 Ke7 a5 Ke6 a6 Kd5']]) {
  test('king reaches center: '+winner, async () => {
    const m = new Match()
    m.hill=true
    for (const move of line.split(' ')) {
      assert.equal(m.over,false)
      if (move.startsWith('Kd')) assert.ok(reachesHill(hillChoices(m.game)[0].move))
      m.play(move)
    }
    assert.equal(m.winner,winner)
    assert.equal(m.game.isGameOver(),false)
    const saved=JSON.parse(m.serialize())
    assert.equal(new Match(saved).winner,winner)
    assert.equal(m.rematch().hill,true)
    assert.throws(()=>new Match({...saved,moves:[...saved.moves,'b2b3']}))
    const entries=await analyze(m,new AbortController().signal,()=>{})
    assert.equal(entries.at(-1).loss,0)
    assert.equal(accuracy(entries.slice(-1),winner),'100%')
    assert.equal(accuracy([],winner),'–')
    assert.equal(accuracy([{move:{color:winner},loss:Infinity}],winner),'0%')
  })
}
test('hill games also end on checkmate',()=>{
  const m = new Match()
  m.hill=true
  for(const move of ['f3','e5','g4','Qh4#']) m.play(move)
  assert.equal(m.winner,'b')
  assert.equal(m.hillWin,false)
})
