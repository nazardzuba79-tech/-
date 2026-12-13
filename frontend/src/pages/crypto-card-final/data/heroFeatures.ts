import type { cardCopy } from './cardCopy';

type Feature = readonly [title: string, detail: string];

export const heroFeatures: Record<keyof typeof cardCopy, {
  highlight: string;
  items: readonly [Feature, Feature, Feature, Feature];
}> = {
  ru: {
    highlight: 'по всему миру',
    items: [
      ['Покупки по всему миру', 'Онлайн и офлайн — в магазинах, ресторанах и путешествиях.'],
      ['Оплата подписок', 'Netflix, ChatGPT, App Store и другие сервисы.'],
      ['Снятие наличных', 'В банкоматах по всему миру в нужной валюте.'],
      ['Крипто ↔ Фиат', 'Мгновенная конвертация криптовалют в USD, EUR, RUB и другие валюты.'],
    ],
  },
  en: {
    highlight: 'around the world',
    items: [
      ['Shop worldwide', 'Online and in stores, at restaurants and on the go.'],
      ['Subscriptions', 'Netflix, ChatGPT, App Store and other services.'],
      ['Cash withdrawals', 'At ATMs worldwide in the currency you need.'],
      ['Crypto ↔ Fiat', 'Instantly convert crypto to USD, EUR, RUB and other currencies.'],
    ],
  },
  es: {
    highlight: 'en todo el mundo',
    items: [
      ['Compras globales', 'En línea, en tiendas, en restaurantes y de viaje.'],
      ['Suscripciones', 'Netflix, ChatGPT, App Store y otros servicios.'],
      ['Retiros de efectivo', 'En cajeros de todo el mundo en la moneda que necesites.'],
      ['Cripto ↔ Fiat', 'Convierte al instante tus criptos a USD, EUR, RUB y otras monedas.'],
    ],
  },
  zh: {
    highlight: '全球',
    items: [
      ['全球购物', '线上线下，在商店、餐厅和旅途中使用。'],
      ['订阅付款', 'Netflix、ChatGPT、App Store 等服务。'],
      ['提取现金', '在世界各地的自动取款机提取所需货币。'],
      ['加密货币 ↔ 法币', '即时将加密货币兑换为美元、欧元、卢布等货币。'],
    ],
  },
  hi: {
    highlight: 'दुनिया भर में',
    items: [
      ['दुनिया भर में खरीदारी', 'ऑनलाइन और ऑफ़लाइन, दुकानों, रेस्तराँ और यात्रा में।'],
      ['सब्सक्रिप्शन', 'Netflix, ChatGPT, App Store और अन्य सेवाएँ।'],
      ['नकद निकासी', 'दुनिया भर के एटीएम से अपनी ज़रूरत की मुद्रा में।'],
      ['क्रिप्टो ↔ फ़िएट', 'क्रिप्टो को तुरंत USD, EUR, RUB और अन्य मुद्राओं में बदलें।'],
    ],
  },
  ja: {
    highlight: '世界中で',
    items: [
      ['世界中で買い物', 'オンラインでも店舗でも、レストランや旅行先でも。'],
      ['定額サービスの支払い', 'Netflix、ChatGPT、App Store など。'],
      ['現金の引き出し', '世界中の ATM で必要な通貨を引き出せます。'],
      ['暗号資産 ↔ 法定通貨', '暗号資産を米ドル、ユーロ、ルーブルなどに即時換算。'],
    ],
  },
  ko: {
    highlight: '전 세계에서',
    items: [
      ['전 세계 쇼핑', '온라인, 오프라인 매장과 식당, 여행지에서 결제하세요.'],
      ['구독 결제', 'Netflix, ChatGPT, App Store 등 다양한 서비스.'],
      ['현금 인출', '전 세계 ATM에서 필요한 통화로 인출하세요.'],
      ['암호화폐 ↔ 법정화폐', '암호화폐를 USD, EUR, RUB 등 다양한 통화로 즉시 환전하세요.'],
    ],
  },
};
