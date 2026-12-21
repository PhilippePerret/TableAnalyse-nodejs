/**
 * Fenêtre cachée de la commande vocale : modèle Vosk (données de
 * l'application, sa://app/voice/), grammaire limitée aux commandes,
 * micro (ou fichier son de contrôle, ?test=<fichier>), phrases entendues
 * envoyées au processus principal (voice:heard).
 */
(async () => {
  const send = (channel, data) => window.api.invoke(channel, data)
  try {
    const params = new URLSearchParams(location.search)
    // Grammaire : mots donnés (contrôles) ou phrases des commandes
    // (cf. lib/voiceCommands.js)
    // (système des harmonies : basse chiffrée, ses phrases)
    const words = params.has('words') ? JSON.parse(params.get('words')) : await import(new URL('js/lib/voiceCommands.js', location.href).href).then(m => { m.setHarmonySystem(params.get('system')) ; return m.commandPhrases() })
    const model = await Vosk.createModel(new URL('/voice/vosk-fr.tar.gz', location.href).href, Number(params.get('log') || 0))
    // (sans mots : tout le vocabulaire du modèle)
    const rec = words.length ? new model.KaldiRecognizer(16000, JSON.stringify([...words, '[unk]'])) : new model.KaldiRecognizer(16000)
    // Débuts de parole (voice:speech, numérotés) : {id, t} (t : secondes
    // de son envoyées à la reconnaissance). La phrase rendue porte le
    // numéro du début le plus proche de son premier mot (temps des mots :
    // setWords), même si une autre phrase a commencé entre-temps
    rec.setWords(true)
    const onsets = []
    let fed = 0, lastLoud = -1, nextId = 1
    rec.on('result', m => {
      const text = String(m.result.text || '').replace(/\[unk\]/g, '').trim()
      const word = (m.result.result || []).find(w => w.word != '[unk]')
      let id = null
      if ( word ) {
        const i = onsets.findLastIndex(o => o.t <= word.start + 0.3)
        if ( i >= 0 ) { id = onsets[i].id ; onsets.splice(0, i + 1) }
      }
      text && send('voice:heard', {text, id})
    })
    // Début de la parole : niveau sonore du bloc +data+ (64 ms) au-dessus
    // du bruit de fond (suivi lentement), avant tout traitement de la
    // reconnaissance
    let floor = 0.005
    const detect = data => {
      let sum = 0
      for ( let i = 0 ; i < data.length ; ++i ) sum += data[i] * data[i]
      const rms = Math.sqrt(sum / data.length)
      const t = fed / 16000
      if ( rms > Math.max(0.01, floor * 4) ) {
        // (début : après au moins 0,3 s de silence)
        if ( lastLoud < 0 || t - lastLoud > 0.3 ) {
          const id = nextId++
          onsets.push({id, t})
          onsets.length > 50 && onsets.shift()
          send('voice:speech', {id})
        }
        lastLoud = t
      } else {
        floor = floor * 0.95 + rms * 0.05
      }
      fed += data.length
    }
    const test = params.get('test')
    if ( test ) {
      const buf = await (await fetch(new URL(`/voice/${test}`, location.href).href)).arrayBuffer()
      const audio = await new AudioContext({sampleRate: 16000}).decodeAudioData(buf)
      const data = audio.getChannelData(0)
      for ( let i = 0 ; i < data.length ; i += 1024 ) detect(data.subarray(i, i + 1024))
      rec.acceptWaveformFloat(data, 16000)
      rec.retrieveFinalResult()
    } else {
      const stream = await navigator.mediaDevices.getUserMedia({audio: {echoCancellation: true, noiseSuppression: true, channelCount: 1}})
      // (16 kHz : fréquence donnée au reconnaisseur)
      const ac = new AudioContext({sampleRate: 16000})
      // (fenêtre cachée, sans clic : contexte audio démarré en pause)
      await ac.resume()
      // Muette (deux fois « m », cf. Voice.js) : micro coupé, rien
      // d'analysé ; muette au départ (?muted=1)
      const mute = on => {
        stream.getTracks().forEach(tr => tr.enabled = !on)
        on ? ac.suspend() : ac.resume()
      }
      window.api.on('voice:mute', ({muted}) => mute(muted))
      params.get('muted') && mute(true)
      const node = ac.createScriptProcessor(1024, 1, 1)
      // Micro qui ne transmet rien (son strictement nul pendant 3 s, micro
      // ouvert) : signalé (errors.voice.silent_microphone)
      const silent = (await import(new URL('js/lib/voiceSilence.js', location.href).href)).silenceWatch(ac.sampleRate)
      window.api.on('voice:mute', () => silent.reset())
      node.onaudioprocess = e => {
        const data = e.inputBuffer.getChannelData(0)
        silent(data) && send('voice:status', {errorKey: 'silent_microphone'})
        detect(data)
        try { rec.acceptWaveform(e.inputBuffer) } catch(err) {}
      }
      ac.createMediaStreamSource(stream).connect(node)
      node.connect(ac.destination)
    }
    send('voice:status', {ready: true})
  } catch(err) {
    send('voice:status', {error: String(err && (err.message || err))})
  }
})()
