import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = path => JSON.parse(fs.readFileSync(new URL(path, import.meta.url), 'utf8'));
const content = read('../public/data/village-content.json');
const sourceResidents = read('../moon-village/residents.json').residents;
const originalDialogue = read('../moon-village/dialogue.json').conversations;
const originalStation = read('../station01.json');
const byId = id => content.cases.find(entry => entry.id === id);
const choices = conversation => Object.values(conversation.nodes).flatMap(node => node.choices || []);
const questIds = new Set(content.cases.map(entry => entry.id));

// These tests validate authored runtime data and physical puzzle contracts.
// They do not substitute for the browser tests of pointer input, drawing or travel.
test('runtime content has six complete chapters, eighteen cases and all twenty-three residents', () => {
  assert.equal(content.storyMode, 'order-driven');
  assert.equal(content.chapters.length, 6);
  assert.equal(content.cases.length, 18);
  assert.equal(content.residents.length, 23);
  assert.equal(Object.keys(content.dialogue.conversations).length, 23);
  assert.equal(questIds.size, 18);
  assert.deepEqual(content.residents.map(person => person.id), sourceResidents.map(person => person.id));
  assert.deepEqual(new Set(content.chapters.flatMap(chapter => chapter.caseIds)), questIds);
  for (const chapter of content.chapters) {
    assert.equal(chapter.caseIds.length, 3);
    assert.equal(chapter.personIds.length, 3);
    for (const [index, id] of chapter.caseIds.entries()) {
      const entry = byId(id);
      assert.equal(entry.chapter, chapter.number);
      assert.equal(entry.personId, chapter.personIds[index]);
      assert.equal(content.residents.find(person => person.id === entry.personId).caseId, id);
    }
  }
});

test('the eight original conversations retain their individual questions and replies', () => {
  for (const [personId, conversation] of Object.entries(originalDialogue)) {
    const current = content.dialogue.conversations[personId];
    for (const [nodeId, node] of Object.entries(conversation.nodes)) {
      for (const original of node.choices || []) {
        const actual = current.nodes[nodeId]?.choices.find(choice => choice.id === original.id);
        assert.ok(actual, `${personId}.${nodeId}.${original.id}`);
        assert.equal(actual.kiri, original.kiri);
        assert.equal(actual.asa, original.asa);
        // The original town invitation is followed by the equally open second home.
        assert.ok(actual.reply.startsWith(original.reply), `${personId}.${original.id} original reply`);
      }
    }
  }
});

test('the remaining fifteen residents retain both authored questions, daily replies and return reactions', () => {
  for (const source of sourceResidents.filter(person => person.chapter > 1)) {
    const dialogue = content.dialogue.conversations[source.id];
    const initial = dialogue.nodes.approach;
    assert.equal(initial.narration, source.conversationDraft.opening);
    for (const authored of source.conversationDraft.choices.filter(choice => choice.question)) {
      const actual = initial.choices.find(choice => choice.id === authored.id);
      assert.equal(actual.kiri, authored.question, source.id);
      assert.equal(actual.reply, authored.reply, source.id);
      if (authored.asaDrawing) assert.equal(actual.asa, authored.asaDrawing);
    }
    assert.equal(dialogue.nodes.returned.narration, source.conversationDraft.afterReturn);
    assert.equal(byId(source.caseId).returned, source.conversationDraft.afterReturn);
  }
});

test('only the concrete request choices record first-heard events; accepting remains a separate choice', () => {
  for (const resident of content.residents) {
    const conversation = content.dialogue.conversations[resident.id];
    const heard = choices(conversation).filter(choice => choice.effects?.some(effect => effect.startsWith('heard:')));
    if (resident.kind !== 'quest') {
      assert.equal(heard.length, 0, resident.id);
      continue;
    }
    assert.equal(heard.length, 1, resident.id);
    assert.ok(heard[0].effects.includes(`heard:${resident.caseId}`));
    assert.ok(heard[0].effects.includes(`fact:${resident.caseId}.request`));
    assert.ok(!heard[0].effects.includes(`accept:${resident.caseId}`));
    assert.ok(choices(conversation).some(choice => choice.effects?.includes(`accept:${resident.caseId}`)));
    assert.ok(heard[0].reply.length > 15);
  }
});

test('both first-chapter homes open after the bell and later chapter requests have no sibling prerequisite', () => {
  for (const personId of ['haru', 'courier']) {
    const person = content.residents.find(resident => resident.id === personId);
    assert.deepEqual(person.placement.entryRequiresResolved, ['bell']);
    assert.deepEqual(person.placement.questRequiresResolved, ['bell']);
    assert.deepEqual(content.dialogue.conversations[personId].requires, ['returned:bell']);
    assert.deepEqual(byId(person.caseId).requiresResolved, ['bell']);
    assert.equal(byId(person.caseId).unlockAfter, 'bell');
  }
  assert.equal(content.dialogue.conversations.courier.entry.beforePrerequisites, undefined);
  for (const entry of content.cases.filter(entry => entry.chapter > 1)) {
    assert.deepEqual(entry.requiresResolved, []);
    assert.deepEqual(content.dialogue.conversations[entry.personId].requires, [`chapter:${entry.chapter}`]);
  }
  assert.ok(!JSON.stringify(content).includes('pending_story_selection'));
});

test('first-chapter physical evidence, alternatives and solution remain the station01 source', () => {
  for (const source of originalStation.cases) {
    const actual = byId(source.id);
    for (const field of ['items', 'actions', 'solution', 'rowPins', 'closing', 'claim']) {
      assert.deepEqual(actual[field], source[field], `${source.id}.${field}`);
    }
  }
});

test('each new appraisal has two physical candidates, two necessary same-item clues and ordered actions', () => {
  for (const entry of content.cases.filter(entry => entry.chapter > 1)) {
    assert.equal(entry.items.length, 2, entry.id);
    assert.equal(entry.evidenceCount, 2);
    assert.equal(entry.solution.itemId, entry.items[0].id);
    assert.equal(entry.solution.subjectId, entry.solution.itemId);
    assert.equal(new Set(entry.solution.clueIds).size, 2);
    assert.equal(entry.actions.length, 2);
    assert.deepEqual(entry.actions[1].requires, [entry.actions[0].id]);
    const actionIds = new Set(entry.actions.map(action => action.id));
    for (const [index, item] of entry.items.entries()) {
      assert.equal(item.pins.length, 2);
      assert.ok(item.frontAlt.includes('まだ'));
      assert.equal(Object.keys(item.after).length, 2);
      for (const pin of item.pins) {
        assert.ok(pin.after.length > 0, `${entry.id} ${pin.id} cannot be pinned unobserved`);
        assert.ok(pin.after.every(action => actionIds.has(action)));
        assert.deepEqual(entry.requiredActions[pin.id], pin.after);
        assert.ok(pin.position.x >= 0 && pin.position.x <= 420);
        assert.ok(pin.position.y >= 0 && pin.position.y <= 300);
      }
      assert.equal(entry.solution.clueIds.every(id => item.pins.some(pin => pin.id === id)), index === 0);
    }
    assert.notDeepEqual(entry.items[0].visual, entry.items[1].visual, entry.id);
    for (const clue of entry.clues) assert.deepEqual(clue.requires, entry.requiredActions[clue.id]);
  }
});

test('the authored physical differences match STORY rather than replacing appraisals with endgame clues', () => {
  const expected = {
    folding_umbrella: [{knots:2,wear:'semicircle'}, {knots:2,wear:'square'}],
    river_rule: [{notches:2,thirdMark:'wave'}, {notches:2,thirdMark:'straight'}],
    bread_ledger: [{receipt:'04:30',route:'high'}, {receipt:'04:30',route:'low'}],
    brass_thimble: [{dents:'rim'}, {dents:'center'}],
    sleeve_pattern: [{triangle:'short'}, {triangle:'long'}],
    festival_dress: [{layers:['triangle_stitches','unequal_folds']}, {layers:['unequal_folds','triangle_stitches']}],
    binoculars: [{eyecup:'owner_left'}, {eyecup:'owner_right'}],
    crate_tag: [{initial:'05:00',corrected:'04:40'}, {initial:'04:40',corrected:'05:00'}],
    harbor_sketch: [{pierGap:'left'}, {pierGap:'right'}],
    father_camera: [{arc:'left',squareMarks:2}, {arc:'right',squareMarks:2}],
    family_photo: [{notch:'left_asymmetric',chair:'right'}, {notch:'right_asymmetric',chair:'right'}],
    timer_receipt: [{serial:'17',requested:12,tested:12,phase:'調整後'}, {serial:'17',requested:12,tested:10,phase:'調整前'}],
    platform_broom: [{worn:'right_round',gripLines:2}, {worn:'left_short',gripLines:2}],
    destination_board: [{oldEnd:'口',rightHole:'oval'}, {oldEnd:'口',rightHole:'round'}],
    night_log: [{inkGap:'bottom',ticketCorner:'right'}, {inkGap:'bottom',ticketCorner:'left'}]
  };
  for (const [id, alternatives] of Object.entries(expected)) {
    alternatives.forEach((properties, index) => {
      for (const [key, value] of Object.entries(properties)) assert.deepEqual(byId(id).items[index].visual[key], value, `${id}.${key}`);
    });
  }
});

test('route evidence preserves the specified nine assignments and requires a real observation target', () => {
  const expected = {fumi:'A',yoshi:'B',nono:'C',kana:'A',sei:'B',nao:'C',en:'A',rii:'B',maki:'C'};
  assert.equal(content.routeEvidence.length, 18);
  const proofIds = content.routeEvidence.flatMap(evidence => [evidence.heard.id, evidence.return.id]);
  assert.equal(new Set(proofIds).size, 36);
  for (const evidence of content.routeEvidence) {
    assert.equal(evidence.caseId, content.residents.find(person => person.id === evidence.personId).caseId);
    assert.equal(evidence.heard.id, `testimony.${evidence.personId}`);
    assert.equal(evidence.return.id, `trace.${evidence.personId}`);
    assert.equal(evidence.return.targetId, `observe-${evidence.personId}`);
    assert.equal(evidence.return.operation, 'inspect');
    assert.ok(evidence.return.location && evidence.return.label && evidence.return.text);
    if (evidence.chapter >= 2 && evidence.chapter <= 4) assert.equal(evidence.route, expected[evidence.personId]);
  }
});

test('context questions depend on acquired proofs and never stand in for physical appraisal', () => {
  const proofIds = new Set(content.routeEvidence.flatMap(evidence => [evidence.heard.id,evidence.return.id]));
  const questionIds = new Set();
  for (const question of content.contextualQuestions) {
    assert.ok(!questionIds.has(question.id)); questionIds.add(question.id);
    assert.ok(content.residents.some(person => person.id === question.personId));
    assert.ok(question.requiresProofs.length > 0);
    assert.ok(question.requiresProofs.every(id => proofIds.has(id)), question.id);
    assert.ok(question.requiresHeard.every(id => questIds.has(id)));
    assert.ok(question.requiresResolved.every(id => questIds.has(id)));
    assert.ok(question.kiri && question.asa && question.reply);
    assert.ok(question.grantsProof.startsWith('context.'));
    assert.ok(!proofIds.has(question.grantsProof));
    assert.ok(!('resolved' in question) && !('solution' in question));
  }
  assert.ok(content.contextualQuestions.some(question => question.personId === 'nono' && question.requiresProofs.includes('testimony.yoshi')));
  assert.ok(content.contextualQuestions.some(question => question.personId === 'yoshi' && question.requiresProofs.includes('testimony.nono')));
});

test('all endgame operations have explicit solutions and acyclic proof dependencies', () => {
  assert.deepEqual(Object.keys(content.endgames), ['A','B','C']);
  for (const route of Object.values(content.endgames)) {
    const available = new Set(content.routeEvidence.flatMap(evidence => [evidence.heard.id,evidence.return.id]));
    const stepIds = new Set();
    for (const step of route.steps) {
      assert.ok(!stepIds.has(step.id)); stepIds.add(step.id);
      assert.ok(step.requiresProofs.every(id => available.has(id)), `${route.id}.${step.id} unmet proof dependency`);
      assert.ok(step.requiresResolved.every(id => questIds.has(id)));
      assert.ok(step.options.length > 0 && step.location && step.targetId && step.success && step.wrong);
      assert.ok(Object.keys(step.solution).length > 0);
      const options = new Set(step.options.map(option => option.id));
      for (const field of ['order','sequence','choices']) if (step.solution[field]) assert.ok(step.solution[field].every(id => options.has(id)), `${step.id}.${field}`);
      if (step.solution.choice) assert.ok(options.has(step.solution.choice));
      if (step.solution.target) assert.ok(step.walkTargets.includes(step.solution.target));
      if (step.grantsProof) available.add(step.grantsProof);
    }
    assert.ok(route.steps.some(step => step.chapter === 5));
    assert.ok(route.steps.some(step => step.chapter === 6));
    assert.ok(route.ending.kiri && route.ending.asa);
  }
});

test('three endgames demand different evidence and actions but all require eighteen returned objects', () => {
  const A = content.endgames.A.steps;
  const B = content.endgames.B.steps;
  const C = content.endgames.C.steps;
  const photos = A.find(step => step.id === 'A_photos');
  assert.deepEqual(photos.solution.order.map(id => photos.options.find(option => option.id === id).seconds), [0,12,24,36]);
  assert.equal(A.find(step => step.kind === 'signal').noTimeLimit, true);
  assert.equal(B.find(step => step.kind === 'permissions').gates.length, 6);
  assert.equal(B.find(step => step.kind === 'permissions').walkTargets.length, 6);
  assert.ok(B.find(step => step.kind === 'map').solution.forbidden.includes('flowerbed'));
  assert.equal(B.find(step => step.id === 'B_receipt').item, 'transfer_receipt_only');
  assert.ok(C.find(step => step.id === 'C_white_note').requiresProofs.includes('trip.boarded'));
  for (const route of Object.values(content.endgames)) {
    assert.equal(route.finalRequiresAllReturned, true);
    for (const suffix of ['_ticket','_destination','_board']) {
      const step = route.steps.find(step => step.id === route.id+suffix);
      assert.equal(step.requiresAllReturned, true);
      assert.deepEqual(new Set(step.requiresResolved), questIds);
    }
  }
});

test('ticket custody and time periods are common to every route; destination choice belongs to Kiri', () => {
  const ticket = content.commonHistory.ticket;
  assert.equal(ticket.owner, 'kiri');
  assert.equal(ticket.depositedAt, '旧七番停車場の窓口');
  assert.equal(ticket.presentLocation, 'station_upper_drawer');
  assert.deepEqual(content.timePeriods.map(period => period.label), ['増水の夜','再会の冬の朝','翌朝']);
  for (const route of Object.values(content.endgames)) {
    assert.equal(route.ticketLocation, ticket.presentLocation);
    const retrieval = route.steps.find(step => step.id === route.id+'_ticket');
    assert.equal(retrieval.item, 'kiri_original_ticket');
    assert.equal(retrieval.ticketLocation, ticket.presentLocation);
    const choice = route.steps.find(step => step.id === route.id+'_destination');
    assert.equal(choice.choiceOwner, 'kiri');
    assert.deepEqual(choice.solution.choices, ['window','bridge','harbor']);
    assert.ok(choice.options.every(option => option.kiri && option.asa && option.morning));
  }
});
