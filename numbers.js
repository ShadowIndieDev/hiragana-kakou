// 教材用に作成した算用数字の線。ひらがなの KanjiVG データとは別に管理する。
// 1ますは109×109。2桁は、左の数字から順に1ますずつ書く。
(() => {
    'use strict';
    const digits = {
        '0': ['M 55,20 C 18,20 18,89 55,89 C 92,89 92,20 55,20'],
        '1': ['M 55,20 L 55,89'],
        '2': ['M 29,34 C 30,12 78,12 80,34 C 83,53 46,71 27,88 L 83,88'],
        '3': ['M 29,25 C 72,8 96,48 53,53 C 98,51 88,104 28,84'],
        '4': ['M 65,20 L 27,65 L 86,65', 'M 69,20 L 69,90'],
        '5': ['M 79,21 L 34,21 L 31,52 C 90,32 99,103 28,85'],
        '6': ['M 77,21 C 54,25 25,50 27,75 C 30,102 85,96 82,70 C 80,47 48,45 29,65'],
        '7': ['M 26,22 L 84,22 C 70,44 54,68 50,90'],
        '8': ['M 55,52 C 8,31 38,6 66,21 C 94,37 69,51 55,52 C 9,69 25,98 57,89 C 97,81 81,61 55,52'],
        '9': ['M 79,43 C 78,10 28,12 28,43 C 28,72 77,68 79,40 C 80,60 68,80 48,91']
    };
    const move = (path, offset) => {
        let coordinate = 0;
        return path.replace(/\d+(?:\.\d+)?/g, value => String(Number(value) + (coordinate++ % 2 === 0 ? offset : 0)));
    };
    window.NUMBER_ITEMS = Array.from({ length: 31 }, (_, i) => String(i + 1));
    window.NUMBER_STROKES = Object.fromEntries(window.NUMBER_ITEMS.map(number => [number,
        [...number].flatMap((digit, cell) => digits[digit].map(path => move(path, cell * 109)))
    ]));
})();
