import zhCN from 'antd/lib/locale/zh_CN';
import zhHK from 'antd/lib/locale/zh_HK';
import enUS from 'antd/lib/locale/en_US';
import jaJP from 'antd/lib/locale/ja_JP';
import ruRU from 'antd/lib/locale/ru_RU';
import frFR from 'antd/lib/locale/fr_FR';
import koKR from 'antd/lib/locale/ko_KR';
import idID from 'antd/lib/locale/id_ID';
import esES from 'antd/lib/locale/es_ES';
import ptBR from 'antd/lib/locale/pt_BR';

const antdLocaleMap = {
  zh_CN: zhCN,
  zh_HK: zhHK,
  en_US: enUS,
  ja_JP: jaJP,
  ru_RU: ruRU,
  fr_FR: frFR,
  ko_KR: koKR,
  id_ID: idID,
  es_ES: esES,
  pt_BR: ptBR,
};

// Unknown languages fall back to English, in line with the default fallbackLng in i18n.ts.
export const getAntdLocale = (language?: string) => antdLocaleMap[language || ''] || enUS;
