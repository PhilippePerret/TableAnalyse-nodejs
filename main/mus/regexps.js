/**
 * Expressions régulières du langage Mus (portage de
 * ScoreImage/lib/required/regexp_lilypond.rb)
 */
import { re } from './ruby.js'

export const REG_REAL = /(?:\-)?[0-9]+(?:\.[0-9]+)?/
export const REG_SIMPLE_NOTE = /[a-g](isis|eses|is|es)?/
export const REG_MARK_OCTAVE_NOT_ABS = /([^=])(['’,]+)/
export const REG_NOTE_CAPT = /(?<note>[a-grs])(?<alter>isis|eses|is|es)?=?(?<octave>[,'’]*)/
export const REG_NOTE_WITH_DUREE_AND_REST = re([REG_NOTE_CAPT, /(?<duration>[0-9]+\.*)?(?<reste>[^ \)]*)/])
export const REG_DUREE_CAPT = /(?<duration>[0-9]+\.*)(?<grace_note>GRN|ACA)?/
export const REG_NOTE_DUREE_SIMPLE = re([REG_NOTE_CAPT, '(', REG_DUREE_CAPT, ')?'])
export const REG_GRACE_INNER = /\\gr\((?<inner>.*?)\)/
export const REG_REPETITION_ASTERISK = re(['\\b', REG_NOTE_CAPT, '(?:', REG_DUREE_CAPT, ')?\\*(?<fois>[0-9]+)'])
export const REG_TRILLE_WITH_TERM = /\\(?<pos>[\^_])?tr\((?<notesdep>.*?)\)\-(?<internotes>.*?)\((?<gnotes>.*?)\)\\\-tr/
export const REG_TRILL_START = /\\([\^_])?tr/
export const REG_LONG_TRILL_START = /\\(?<pos>[\^_])?tr\((?<inner>.*?)\)\-/
export const REG_TRILL_END = /\\\-tr/
export const REG_DOIGTE = /(?<pos>[\-_\^])(?<doigt1>[1-5])(?:\~(?<doigt2>[1-5]))?/
export const REG_SUBSTITUTION_DOIGTE = /(?<pos>[\-_\^])(?<doigt1>[1-5])\~(?<doigt2>[1-5])/
