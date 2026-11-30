import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isSameTabNavigation } from '@/lib/navigation-link';

const click = {
  defaultPrevented: false,
  button: 0,
  altKey: false,
  ctrlKey: false,
  metaKey: false,
  shiftKey: false
};

function link(href: string | null, target = '', download = false) {
  return {
    target,
    getAttribute: (name: string) => (name === 'href' ? href : null),
    hasAttribute: (name: string) => name === 'download' && download
  };
}

test('confirma navegação na mesma aba e deixa passar ações que mantêm a página aberta', () => {
  assert.equal(isSameTabNavigation(click, link('/materiais')), true);
  assert.equal(isSameTabNavigation(click, link('/materiais', '_self')), true);
  for (const event of [
    { ...click, defaultPrevented: true },
    { ...click, button: 1 },
    { ...click, altKey: true },
    { ...click, ctrlKey: true },
    { ...click, metaKey: true },
    { ...click, shiftKey: true }
  ]) {
    assert.equal(isSameTabNavigation(event, link('/materiais')), false);
  }
  for (const anchor of [
    link(null),
    link('#main'),
    link('/materiais', '_blank'),
    link('/materiais', 'outra-janela'),
    link('/arquivo.pdf', '', true)
  ]) {
    assert.equal(isSameTabNavigation(click, anchor), false);
  }
});
