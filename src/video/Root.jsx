import React from 'react';
import { Composition } from 'remotion';
import { NewsReelComposition } from './NewsReelComposition.jsx';

export const RemotionRoot = () => {
  return (
    <Composition
      id="EnrootNewsClip"
      component={NewsReelComposition}
      durationInFrames={93}
      fps={30}
      width={1080}
      height={1920}
      defaultProps={{
        storyId: '',
        category: '',
        brandSuffix: 'telugu.news',
        kicker: 'TELANGANA',
        headline: 'తెలంగాణ గ్రామీణ ఆవిష్కరణలకు కొత్త అవకాశాలు',
        summary: 'తెలంగాణలో గ్రామీణ యువత, మహిళలకు కొత్త ఆవిష్కరణ కేంద్రాల ద్వారా శిక్షణ, నిధులు అందించేందుకు ప్రభుత్వం చర్యలు ప్రారంభించింది.',
        fullBody: 'జిల్లాల వారీగా ఏర్పాటు చేసే ఆవిష్కరణ కేంద్రాలు స్థానిక సమస్యలకు పరిష్కారాలను అభివృద్ధి చేయడానికి విద్యార్థులు, మహిళలు మరియు చిన్న సంస్థలకు మార్గదర్శకత్వాన్ని అందిస్తాయి.\n\nఈ కార్యక్రమం ద్వారా సాంకేతిక సహాయం, ప్రాజెక్టు రూపకల్పన, నిధుల మార్గదర్శకత్వం అందించనున్నారు.',
        source: 'EnrootOne Desk',
        imageUrl: '',
        incidentVideoUrl: '',
        videoWidth: 0,
        videoHeight: 0,
        hasIncidentAudio: true,
        style: {
          bg: '#faf7f0',
          surface: '#ffffff',
          ink: '#141619',
          muted: '#525866',
          accent: '#dc2626',
          accentInk: '#ffffff',
          line: '#e4ded2',
          dark: false,
          font: 'serif'
        },
        photoPalette: ['#111927', '#23395b', '#dc2626']
      }}
    />
  );
};
