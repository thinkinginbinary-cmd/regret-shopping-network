// Barry's night shift. Runs inside YOUR Google account, never on Barry's machine.
//
// What it does: looks at the files directly inside ONE folder and sends Barry each file's
// name, created date, last edited date, and a scrambled id so he can recognise it tomorrow.
// What it does not do: open files, send contents, look in subfolders or any other folder.
//
// Be aware: Google has no "one folder only" permission for scripts. The permission screen will say
// this script can see all your Drive files. The limit to one folder is in the code below, so read it first.
//
// Script properties to set: BARRY_URL, BARRY_IMPORT_KEY, FOLDER_ID (the last part of the folder's web address).
const PRIVATE = /diar|dairy|journ|jurnal|personal|private|secret|pass?word|passport|medical|medicine|health|blood|pregnan|therap|bank|salary|cnic|divorce|\blove\b|letter to|testament|zaati|khufia|tankhwah|ilaj|tagebuch|íntimo|intimo|ڈائری|ذاتی|خفیہ|تنخواہ|علاج|عشق/i;

function nightShift() {
  const p = PropertiesService.getScriptProperties();
  const it = DriveApp.getFolderById(p.getProperty('FOLDER_ID')).getFiles(), files = [];
  while (it.hasNext() && files.length < 200) {
    const f = it.next(), name = f.getName();
    if (PRIVATE.test(name)) continue;
    files.push({id: Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, f.getId())).slice(0, 16),
                name: name, created: f.getDateCreated().toISOString(), modified: f.getLastUpdated().toISOString()});
  }
  const r = UrlFetchApp.fetch(p.getProperty('BARRY_URL') + '/api/import', {method: 'post', contentType: 'application/json',
    headers: {'x-import-key': p.getProperty('BARRY_IMPORT_KEY')}, payload: JSON.stringify({files: files}), muteHttpExceptions: true});
  if (r.getResponseCode() !== 200) throw new Error('Barry did not get the list: ' + r.getResponseCode());
  Logger.log(files.length + ' names sent. ' + r.getContentText());
}

// Run this once to make it happen every night around 3am.
function startNightShift() {
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('nightShift').timeBased().everyDays(1).atHour(3).create();
}
