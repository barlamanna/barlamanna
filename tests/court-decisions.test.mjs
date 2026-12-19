import assert from 'node:assert/strict';
import test from 'node:test';
import { classifyDecisionChamber, stripTags } from '../scripts/check-court-decisions.mjs';

test('stripTags removes scripts, styles, and HTML tags', () => {
  const html = '<style>.a{}</style><p>ملف عدد : <b>554/26</b></p><script>alert(1)</script>';
  assert.equal(stripTags(html), 'ملف عدد : 554/26');
});

test('classifyDecisionChamber identifies Chamber of Councillors only', () => {
  const html = '<p>تصرح بشغور المقعد الذي كانت تشغله السيدة سعيدة بلخير بمجلس المستشارين</p>';
  assert.equal(classifyDecisionChamber(html), 'councillors');
});

test('classifyDecisionChamber identifies Chamber of Representatives only', () => {
  const html = '<p>تصرح بشغور المقعد الذي كان يشغله السيد فلان بمجلس النواب</p>';
  assert.equal(classifyDecisionChamber(html), 'representatives');
});

test('classifyDecisionChamber returns both when both chambers appear', () => {
  const html = '<p>مجلس النواب ومجلس المستشارين</p>';
  assert.equal(classifyDecisionChamber(html), 'both');
});

test('classifyDecisionChamber returns unknown when neither chamber appears', () => {
  const html = '<p>قرار يتعلق بقانون تنظيمي للمحكمة الدستورية</p>';
  assert.equal(classifyDecisionChamber(html), 'unknown');
});
