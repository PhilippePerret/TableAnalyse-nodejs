/**
 * Groupements de portées (portage de
 * ScoreImage/lib/required/System_Group_Staff.rb)
 */
import { strip, nilIfEmpty } from './ruby.js'
import { ERREUR } from './errors.js'

export class Group {
  constructor(){ this.staves = [] ; this._groupCharacter = undefined ; this._barsLinked = undefined }

  get name(){ return this._name !== undefined ? this._name : (this._name = this.getGroupName()) }
  get named(){ return this.name !== null && this.name !== undefined }

  get startMark(){
    if ( this._startMark === undefined ) {
      this._startMark = (this.groupCharacter === undefined || this.groupCharacter === null)
        ? '<<'
        : `\\new ${this.groupType} ${this.nameMark}<<`
    }
    return this._startMark
  }
  get endMark(){ return '>>' }

  addStaff(staff){ this.staves.unshift(staff) }
  get stavesCount(){ return this._stavesCount ?? (this._stavesCount = this.staves.length) }

  get groupType(){
    switch(this.groupCharacter){
      case '{': return 'GrandStaff'
      case '[': return this.barsLinked ? 'StaffGroup' : 'ChoirStaff'
    }
    return undefined
  }
  get nameMark(){ return this.named ? `\\with { instrumentName = "${this.name}" } ` : '' }

  get groupCharacter(){ return this._groupCharacter }
  set groupCharacter(v){ this._groupCharacter = v }
  get barsLinked(){ return this._barsLinked !== false }
  set barsLinked(v){ this._barsLinked = v }

  getGroupName(){
    const nf = this.staves[0].name
    const nft = String(nf).toLowerCase()
    for ( const staff of this.staves ) {
      if ( String(staff.name).toLowerCase() != nft ) return null
    }
    return nf
  }
}

export class System extends Group {

  static parse(staffNames, staffKeys){
    staffNames = staffNames || ''
    staffKeys  = staffKeys  || ''
    const sys = new System()
    staffKeys  = typeof staffKeys == 'string' ? staffKeys.split(',').map(k => strip(k)) : []
    staffNames = typeof staffNames == 'string' ? staffNames.split(',') : []
    // (String#split : éléments vides finaux retirés)
    const trim = a => { while ( a.length && a[a.length - 1] === '' ) a.pop() ; return a }
    trim(staffKeys) ; trim(staffNames)
    const nbNames = staffNames.length, nbKeys = staffKeys.length
    if ( nbKeys != nbNames ) {
      if ( nbNames > 0 && nbKeys > 0 ) throw new Error(ERREUR[200])
      else if ( nbNames == 0 ) staffNames = Array(nbKeys).fill('')
      else if ( nbKeys == 0 ) staffKeys = Array(nbNames).fill('G')
    }
    let current = null
    staffNames.forEach((staffName, idx) => {
      const staff = new Staff()
      let sname = strip(staffName)
      staff.key = staffKeys[idx]
      if ( sname.startsWith('{') || sname.startsWith('[') ) {
        if ( current !== null ) throw new Error(ERREUR[500])
        current = new Group()
        sys.groupsCount += 1
        current.groupCharacter = sname[0]
        sname = strip(sname.slice(1))
        if ( /^[\[\{]/.test(sname) ) throw new Error(ERREUR[500])
        current.barsLinked = (sname[0] != '-')
        if ( !current.barsLinked ) sname = strip(sname.slice(1))
        staff.name = sname
        staff.isLast()
        staff.group = current
      } else if ( sname.endsWith('}') || sname.endsWith(']') ) {
        sname = strip(sname.slice(0, -1))
        staff.isFirst()
        staff.group = current
        current = null
      } else {
        staff.group = current
      }
      staff.name = nilIfEmpty(sname)
      sys.addStaff(staff)
    })
    if ( current !== null ) throw new Error(ERREUR[501])
    sys.checkIfSystemInSpecialGroup()
    return sys
  }

  constructor(){ super() ; this.groupsCount = 0 }

  get groups(){
    if ( !this._groups ) {
      const seen = []
      this.staves.forEach(st => st.group && !seen.includes(st.group) && seen.push(st.group))
      this._groups = seen
    }
    return this._groups
  }

  checkIfSystemInSpecialGroup(){
    if ( this.groupsCount == 0 ) return
    if ( this.stavesCount < 2 ) return
    const first = this.staves[0], last = this.staves[this.staves.length - 1]
    if ( !first.group || !last.group ) return
    if ( first.group === last.group ) {
      this._startMark = first.group.startMark
      let grpName = first.name
      this.staves.forEach(st => {
        st._group = null
        if ( st.name != grpName ) grpName = null
      })
      if ( grpName !== null && grpName !== undefined ) {
        this._name = grpName
        this.staves.forEach(st => st.name = null)
      }
    }
  }
}

const REG_ALTE_IN_NAME = /^.*_([bd#])_.*$/

export class Staff {
  constructor(){ this._group = null ; this._isLast = false ; this._isFirst = false ; this.name = undefined ; this.key = undefined }

  get finalName(){
    if ( this.inGroup && this.group.named ) return null
    return (this.name === null || this.name === undefined) ? this.name : this.formatedName
  }
  get formatedName(){
    if ( this._formatedName === undefined ) {
      const n = this.name
      if ( n && REG_ALTE_IN_NAME.test(n) ) {
        const letter = n.match(REG_ALTE_IN_NAME)[1]
        const withBemol = letter == 'b'
        const alte = withBemol ? 'flat' : 'sharp'
        const vspace = withBemol ? '0.2' : '0.3'
        const fsize = withBemol ? 'small' : 'teeny'
        const parts = n.split(`_${letter}_`)
        const before = parts[0], after = parts[1] ?? ''
        this._formatedName = `\\markup { \\concat { \\column { "${before}" } \\column { \\vspace #-${vspace} { \\${fsize} \\${alte} } } \\column { "${after}" } } }`
      } else {
        this._formatedName = `"${n ?? ''}"`
      }
    }
    return this._formatedName
  }

  get inGroup(){ return this.group !== null && this.group !== undefined }
  get lastStaff(){ return this._isLast === true }
  get firstStaff(){ return this._isFirst === true }
  get group(){ return this._group }
  set group(g){ this._group = g ; g && g.addStaff(this) }
  isLast(){ this._isLast = true }
  isFirst(){ this._isFirst = true }
}
