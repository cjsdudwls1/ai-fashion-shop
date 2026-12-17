/**
 * 프로젝트 공통 상수: 카테고리, 색상, 사이즈
 */

// 카테고리 (키는 DB 저장값, 값은 화면 표시용)
export const CATEGORIES: Record<string, string> = {
    'short-sleeve': '반팔',
    'long-sleeve': '긴팔',
    'sleeveless': '민소매',
    'shirt': '셔츠',
    'blouse': '블라우스',
    'knit': '니트',
    'sweater': '스웨터',
    'hoodie': '후드',
    'sweatshirt': '맨투맨',
    'pants': '긴바지',
    'shorts': '반바지',
    'skirt': '치마',
    'denim': '데님',
    'jeans': '청바지',
    'slacks': '슬랙스',
    'jacket': '재킷',
    'jumper': '점퍼',
    'coat': '코트',
    'padding': '패딩',
    'cardigan': '가디건',
    'vest': '조끼',
    'onepiece': '원피스',
    'set': '세트',
    'twopiece': '투피스',
    'training': '트레이닝복',
    'underwear': '속옷',
    'innerwear': '언더웨어',
    'socks': '양말',
    'shoes': '신발',
    'hat': '모자',
    'scarf': '스카프/머플러',
    'belt': '벨트',
    'necklace': '목걸이',
    'bracelet': '팔찌',
    'ring': '반지',
    'earring': '귀걸이',
    'watch': '시계',
    'bag': '가방',
    'sunglasses': '선글라스',
    'accessory': '액세서리',
    'etc': '기타',
};

// 쇼핑몰 상단 필터 / 관리자 선택용 그룹
export const CATEGORY_GROUPS: { key: string; label: string; keys: string[] }[] = [
    { key: 'top', label: '상의', keys: ['short-sleeve', 'long-sleeve', 'sleeveless', 'shirt', 'blouse', 'knit', 'sweater', 'hoodie', 'sweatshirt'] },
    { key: 'bottom', label: '하의', keys: ['pants', 'shorts', 'skirt', 'denim', 'jeans', 'slacks'] },
    { key: 'outer', label: '아우터', keys: ['jacket', 'jumper', 'coat', 'padding', 'cardigan', 'vest'] },
    { key: 'dress', label: '원피스/세트', keys: ['onepiece', 'set', 'twopiece', 'training'] },
    { key: 'inner', label: '이너/잡화', keys: ['underwear', 'innerwear', 'socks', 'shoes', 'hat', 'scarf', 'belt'] },
    { key: 'acc', label: '액세서리', keys: ['necklace', 'bracelet', 'ring', 'earring', 'watch', 'bag', 'sunglasses', 'accessory', 'etc'] },
];

export const categoryLabel = (key?: string | null) => (key && CATEGORIES[key]) || key || '기타';

/** 카테고리 키 → 그룹 키 */
export function categoryGroupOf(key: string): string | undefined {
    return CATEGORY_GROUPS.find(g => g.keys.includes(key))?.key;
}

export const GENDER_LABEL: Record<string, string> = { female: '여성', male: '남성', unisex: '남녀공용' };

// 자주 쓰는 색상 (관리자 빠른 선택 + 색상 점 표시)
export const COMMON_COLORS = [
    { name: '블랙', hex: '#000000' },
    { name: '화이트', hex: '#ffffff' },
    { name: '아이보리', hex: '#fffff0' },
    { name: '베이지', hex: '#e8dcc4' },
    { name: '그레이', hex: '#9e9e9e' },
    { name: '차콜', hex: '#37474f' },
    { name: '네이비', hex: '#1a237e' },
    { name: '블루', hex: '#2196f3' },
    { name: '스카이블루', hex: '#87ceeb' },
    { name: '브라운', hex: '#795548' },
    { name: '카키', hex: '#6b6b3a' },
    { name: '그린', hex: '#4caf50' },
    { name: '레드', hex: '#d32f2f' },
    { name: '핑크', hex: '#f48fb1' },
    { name: '퍼플', hex: '#9c27b0' },
    { name: '옐로우', hex: '#ffeb3b' },
    { name: '오렌지', hex: '#ff9800' },
] as const;

export function colorHex(name: string): string | undefined {
    return COMMON_COLORS.find(c => c.name === name)?.hex;
}

export const COMMON_SIZES = ['XS', 'S', 'M', 'L', 'XL', '2XL', '3XL', 'FREE', '44', '55', '66', '77', '26', '28', '30', '32', '34', '36'] as const;
