//! Keep the existing IndexedDB library, projects and recovery session.
const LEGACY_DB_NAME='PulseStudio';
//! Recognize the original eight-byte bank header.
const LEGACY_BANK_SIGNATURE='PULSEBN1';
//! Let the file picker select older backups.
const LEGACY_BANK_EXTENSION='.pulsebank';
const GUIDE_ADDRESS='https://clankbox.app/guide/';
const BANK_SIGNATURE='CLANKBK1',SONG_SIGNATURE='CLANKSG1';
// Only the test page sets this, before the app starts. Its checks add the hooks.
const testHost=globalThis.clankerTest,testMode=!!testHost;
const testsAsked=new URLSearchParams(location.search).has('test');
const debugScore=new URLSearchParams(location.search).has('debug');
const databaseName=testMode?'ClankerStudio-test-'+crypto.getRandomValues(new Uint32Array(2)).join('-'):LEGACY_DB_NAME;

export {GUIDE_ADDRESS,BANK_SIGNATURE,SONG_SIGNATURE,LEGACY_BANK_EXTENSION,LEGACY_BANK_SIGNATURE,LEGACY_DB_NAME,databaseName,
 debugScore,testHost,testMode,testsAsked};
