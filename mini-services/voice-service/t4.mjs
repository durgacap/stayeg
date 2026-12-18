import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';
const tts = new MsEdgeTTS();
await tts.setMetadata('te-IN-ShrutiNeural', OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
const anyTts = tts;
for (const k of ['WSS_URL','TRUSTED_CLIENT_TOKEN','_voice','_outputFormat','voiceLocale']) {
  try { console.log(k, '=', JSON.stringify(anyTts[k] ?? anyTts[`_${k}`] ?? '<none>')); } catch { console.log(k, '<err>'); }
}
