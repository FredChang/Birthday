/**
 * 生日與重要節日祝福賀詞範本模組
 */

export const GREETING_CATEGORIES = [
  {
    id: 'friend',
    label: '朋友／同學',
    templates: [
      '{name} 生日快樂！🎂 願你新的一歲每天都有好心情，想吃的美食吃不完、想去的地方都能去，平安健康順心！',
      'Happy Birthday {name}！🎉 感謝一直以來的陪伴與照顧，祝你新的一年事業與生活都大豐收，我們找時間一起慶祝！',
      '{name} 祝你生日快樂✨ 永遠保持對生活的熱情，心想事成、好運連連，天天開心！'
    ]
  },
  {
    id: 'family',
    label: '長輩／家人',
    templates: [
      '親愛的{name}，祝您生日快樂！🎂 感謝您一直以來的辛勞與付出，祝福您身體健康、天天開心、平安順遂！',
      '祝{name}生日快樂、福如東海、壽比南山！❤️ 願您每天都笑口常開，健康活力滿滿，我們永遠愛您！',
      '{name}生日快樂！🌸 希望新的一歲一切順心平安，記得多照顧身體，有空我們一起好好吃頓飯！'
    ]
  },
  {
    id: 'partner',
    label: '情侶／另一半',
    templates: [
      '親愛的{name}，生日快樂！💝 謝謝你一直陪在我身邊，未來的每個生日我都想陪你一起過，願你每天都幸福快樂！',
      'Happy Birthday to my favorite person {name} ✨ 願所有的美好與幸運都圍繞著你，今天你最大，想要什麼都盡量說！'
    ]
  },
  {
    id: 'work',
    label: '同事／主管／客戶',
    templates: [
      '{name} 您好，祝您生日快樂！🎂 感謝平日在工作上的支持與協助，祝福您新的一歲事事順心、業績長紅、身體健康！',
      '祝 {name} 生日快樂！🎉 願您新的一年工作順利、靈感不斷、生活平衡愉快！'
    ]
  },
  {
    id: 'anniversary',
    label: '紀念日／重要時程',
    templates: [
      '親愛的{name}，今天是我們的特別紀念日！💐 感謝一路以來的珍惜與陪伴，願我們未來繼續一起創造更多美好回憶！',
      '提醒一下：今天是「{name}」的重要日子！📅 祝福一切順利圓滿！'
    ]
  }
];

export function formatGreeting(template, name) {
  const displayName = String(name || '').trim() || '你';
  return String(template || '').replaceAll('{name}', displayName);
}
