// Which browsers may lose a song that is only saved in them, by what they call themselves.
// Safari deletes what a site stored after seven days of use without a visit to it. The browsers
// inside TikTok and Instagram can have a storage of their own.
export function savingRisk(agent){
 if(/Instagram|musical_ly|BytedanceWebview|trill_|TikTok/i.test(agent))return 'inside';
 return /Version\/[\d.]+.* Safari\//.test(agent)&&!/Chrom|Android|CriOS|FxiOS|Edg|OPT\/|Ddg\/|GSA\//.test(agent)?'safari':'';
}
const LOSS={safari:'Safari can delete songs you don’t open for a week.',inside:'Songs saved here may not show up in your normal browser.'};
export const keepNote=(risk,link)=>risk?LOSS[risk]+' Keep a copy: '+(link?'Copy link or ':'')+'Save to file.':'';
