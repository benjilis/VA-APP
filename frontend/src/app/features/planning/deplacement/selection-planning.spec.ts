import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { SelectionPlanning } from './selection-planning';

describe('SelectionPlanning (F11-C3)', () => {
  let selection: SelectionPlanning;
  beforeEach(() => {
    TestBed.configureTestingModule({});
    selection = TestBed.inject(SelectionPlanning);
  });

  it('F11-C3 la sélection est vide au départ', () => {
    expect(selection.ids()).toEqual([]);
  });

  it('F11-C3 clic sans Ctrl : la sélection devient [id]', () => {
    selection.basculer('a1', false);
    expect(selection.ids()).toEqual(['a1']);
  });

  it('F11-C3 clic sans Ctrl sur un autre bloc : remplace la sélection', () => {
    selection.basculer('a1', false);
    selection.basculer('a2', true);
    selection.basculer('a3', false);
    expect(selection.ids()).toEqual(['a3']);
  });

  it('F11-C3 Ctrl+clic ajoute un bloc à la sélection', () => {
    selection.basculer('a1', false);
    selection.basculer('a2', true);
    selection.basculer('a3', true);
    expect(selection.ids()).toEqual(['a1', 'a2', 'a3']);
  });

  it('F11-C3 Ctrl+clic sur un bloc déjà sélectionné le retire', () => {
    selection.basculer('a1', true);
    selection.basculer('a2', true);
    selection.basculer('a1', true);
    expect(selection.ids()).toEqual(['a2']);
  });

  it('F11-C3 Ctrl+clic sur le dernier bloc sélectionné vide la sélection (limite)', () => {
    selection.basculer('a1', true);
    selection.basculer('a1', true);
    expect(selection.ids()).toEqual([]);
  });

  it('F11-C3 vider() remet la sélection à zéro', () => {
    selection.basculer('a1', true);
    selection.basculer('a2', true);
    selection.vider();
    expect(selection.ids()).toEqual([]);
  });

  it('F11-C3 pas de doublon après plusieurs Ctrl+clics sur le même id', () => {
    selection.basculer('a1', true);
    selection.basculer('a1', true);
    selection.basculer('a1', true);
    expect(selection.ids()).toEqual(['a1']);
  });
});
