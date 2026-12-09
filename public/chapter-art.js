// Supplied release chapter plates are separate from earned postcards.
export const CHAPTER_ART = [
 '向かい合う窓の間に小さな鈴が置かれた、夕暮れの待合室',
 '雨が上がり、石橋の向こうのパン屋に灯りがともる通り',
 '仕立屋の窓から見える横丁。店先には糸巻きと祭りの飾り',
 '二つの灯りが水に映る、木舟をつないだ静かな港',
 '石垣に囲まれた庭で、古い写真機が空いた椅子に向いている',
 '鎧戸の開いた家並みの先で、夜が明ける始発のホーム'
].map((description,index)=>({src:'/assets/village/chapter-art/chapter-0'+(index+1)+'.webp',description}));

export const ENDING_ART = {
 A:{src:'/assets/village/ending-a-farewell.png',description:'列車の木枠の窓越しに、紫のショールのチヨが手を上げて見送る朝。'},
 B:{src:'/assets/village/ending-b-final.webp',description:'住民が許した庭の道が、七番目の停車場へつながる朝。'},
 C:{src:'/assets/village/ending-c-final.webp',description:'翌朝の便りと、自分で選ぶ行先が残る窓口。'}
};
