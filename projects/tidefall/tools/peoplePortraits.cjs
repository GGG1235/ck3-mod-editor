// Portrait palette coordinates, facial proportions and wardrobe. No bundled game assets.
// Principal morph channels use 128 as the midpoint. Blend shapes use signed strengths.
const faces = {
  mist:  [[88,176,76,78,199,84], [111,142,145,118,142,122,103,154,120,151,119,106,147,136], [48,25,-19,48,-38,37], 'wavy', 4, 'northern', 86],
  pine:  [[176,123,59,86,121,96], [168,151,114,155,115,164,167,123,111,167,154,143,147,156], [34,69,-17,-33,57,72], 'wavy', 5, 'western', 175],
  frost: [[65,37,31,51,218,59], [126,97,116,135,111,125,128,157,109,126,127,151,105,139], [-14,-39,47,31,-11,-23], 'straight', 2, 'northern', 34],
  dawn:  [[41,228,214,94,80,204], [133,135,158,102,146,138,119,128,152,104,118,137,127,141], [63,18,76,34,-32,2], 'straight', 3, 'tgp_chinese', 175],
  reed:  [[51,212,197,106,95,187], [129,125,138,96,141,115,114,163,145,123,138,132,116,98], [51,-23,69,-8,-40,-21], 'straight', 1, 'tgp_chinese', 120],
  glass: [[160,153,114,94,92,115], [117,109,147,157,113,130,101,108,115,157,112,118,154,123], [22,-32,-52,53,65,47], 'curly', 6, 'mena', 74],
  salt:  [[96,201,106,113,81,154], [157,143,120,157,122,154,169,113,136,93,132,120,151,112], [-27,38,-24,-21,82,60], 'wavy', 7, 'mena', 217],
  dusk:  [[88,201,48,68,162,100], [151,162,105,162,102,117,145,146,112,110,120,164,131,153], [59,-12,-20,12,41,-48], 'curly', 4, 'western', 132],
};
const morphs = 'chin_height chin_width eye_angle eye_depth eye_distance forehead_width jaw_width head_height head_width mouth_corner_height mouth_width neck_length neck_width head_profile'.split(' ');
const shapes = 'cheek_height cheek_width eye_fold_shape eye_size nose_forward nose_size'.split(' ');

// CK3 1.21 validates every inheritable channel in persistent DNA, even at neutral strength.
// Derive secondary proportions from each character's authored jaw, brow and cheek profiles.
function secondaryFeatures(realm, gene, morph, signed) {
  const [chin, chinW, angle, depth, distance, brow, jaw, height, width, smile, lips, neck, neckW, profile] = morph;
  const [cheek, cheekW, fold, eyes, bridge, nose] = signed;
  const mean = (a, b) => Math.round((a+b)/2);
  const proportions = {
    chin_forward: mean(chin, profile), eye_height: mean(angle, height), eye_shut: 129 - Math.round(eyes/4),
    forehead_angle: mean(depth, profile), forehead_brow_height: mean(angle, brow),
    forehead_roundness: 166 - Math.round(cheekW/3), forehead_height: mean(height, brow),
    head_top_height: mean(neck, height), head_top_width: mean(width, brow) + 8,
    jaw_angle: mean(jaw, chinW), jaw_forward: mean(chin, depth), jaw_height: mean(chin, height),
    mouth_corner_depth: mean(depth, lips), mouth_forward: mean(profile, depth), mouth_height: mean(chin, smile),
    mouth_upper_lip_size: mean(lips, chinW), mouth_lower_lip_size: mean(lips, jaw) - 5,
    mouth_open: mean(88, smile),
  };
  for (const [key, n] of Object.entries(proportions))
    gene('gene_' + key, key + (n >= 128 ? '_pos' : '_neg'), n, mean(n, 128));
  const blends = {
    cheek_forward: cheek - 12, ear_angle: brow - 115, ear_inner_shape: 58 + (height - width),
    ear_outward: width - 151, ear_size: neckW - 109,
    eye_corner_depth: fold > 50 ? -117 : 123, eye_upper_lid_size: eyes - fold,
    forehead_brow_curve: angle - depth, forehead_brow_forward: depth - 96,
    forehead_brow_inner_height: smile - 140, forehead_brow_outer_height: angle - 109,
    forehead_brow_width: brow - 114, jaw_def: jaw - 106,
    mouth_lower_lip_def: Math.abs(cheekW) + 18, mouth_lower_lip_full: lips - 108,
    mouth_lower_lip_pad: smile - 162, mouth_lower_lip_width: lips - 154,
    mouth_philtrum_def: Math.abs(chinW - 128) + 20, mouth_philtrum_shape: chinW - 94,
    mouth_philtrum_width: distance - 163, mouth_upper_lip_def: Math.abs(smile - 128) + 17,
    mouth_upper_lip_full: lips - 87, mouth_upper_lip_profile: smile - 99, mouth_upper_lip_width: jaw - 141,
    nose_height: bridge - 23, nose_length: nose + 16, nose_nostril_height: nose - 24,
    nose_nostril_width: nose - bridge, nose_profile: bridge - 8, nose_ridge_angle: depth - 124,
    nose_ridge_width: distance - 149, nose_tip_angle: nose - bridge, nose_tip_forward: bridge - 19,
    nose_tip_width: cheekW - 26,
  };
  for (const [key, n] of Object.entries(blends))
    gene('gene_bs_' + key, key + (n >= 0 ? '_pos' : '_neg'), Math.abs(n), Math.round(Math.abs(n)*0.62));
  gene('gene_bs_ear_bend', realm.index % 2 ? 'ear_upper_bend_pos' : 'ear_lower_bend_pos', 47 + realm.index * 6);
  const variant = n => '0' + (1 + realm.index % n);
  const detail = (key, channel, value) => gene('face_detail_' + key, channel, value);
  detail('cheek_def', 'cheek_def_' + variant(2), Math.abs(cheek) + 23);
  detail('cheek_fat', 'cheek_fat_' + variant(4) + '_pos', Math.abs(cheekW) + 8);
  detail('chin_cleft', chinW > 140 ? 'chin_cleft' : 'chin_dimple', Math.round(chinW / 9));
  detail('chin_def', 'chin_def', chin - 22);
  detail('eye_lower_lid_def', 'eye_lower_lid_def', angle - 36);
  detail('eye_socket', 'eye_socket_' + variant(3), depth - 55);
  detail('nasolabial', 'nasolabial_' + variant(4), realm.age + 4);
  detail('nose_ridge_def', bridge < 0 ? 'nose_ridge_def_neg' : 'nose_ridge_def_pos', Math.abs(bridge));
  detail('nose_tip_def', 'nose_tip_def', profile - 48);
  detail('temple_def', 'temple_def', brow + 24);
  gene('expression_brow_wrinkles', 'brow_wrinkles_' + variant(4), realm.age * 2);
  gene('expression_eye_wrinkles', 'eye_wrinkles_' + variant(3), realm.age * 3 + 19);
  gene('expression_forehead_wrinkles', 'forehead_wrinkles_' + variant(3), realm.age * 3);
  gene('expression_other', 'cheek_wrinkles_both_01', 0);
  gene('gene_bs_body_type', 'body_fat_head_fat_medium', mean(neckW, 128));
  gene('gene_bs_body_shape', 'body_shape_average', 10);
  gene('gene_bs_bust', 'bust_default', 128);
  gene('gene_body_hair', realm.sex === 'female' ? 'body_hair_sparse' : 'body_hair_avg', width);
  gene('gene_baldness', 'no_baldness', 127);
}

function genes(realm, dressed = false) {
  const [colors, morph, shapesSigned, hair, complexion, style, accent] = faces[realm.id];
  const lines = [];
  const gene = (name, key, value, second = value) =>
    lines.push(`${name} = { "${key}" ${value} "${key}" ${second} }`);
  ['hair_color', 'skin_color', 'eye_color'].forEach((name, i) => {
    const [x, y] = colors.slice(i*2, i*2+2);
    lines.push(`${name} = { ${x} ${y} ${x+9} ${y-11} }`);
  });
  morphs.forEach((key, i) => {
    const n = morph[i];
    gene('gene_' + key, key + (n >= 128 ? '_pos' : '_neg'), n, Math.round((n+128)/2));
  });
  shapes.forEach((key, i) => {
    const n = shapesSigned[i];
    gene('gene_bs_' + key, key + (n >= 0 ? '_pos' : '_neg'), Math.abs(n), Math.round(Math.abs(n)*0.62));
  });
  secondaryFeatures(realm, gene, morph, shapesSigned);
  gene('complexion', 'complexion_' + complexion, 132);
  gene('gene_height', 'normal_height', morph[7]);
  gene('gene_age', 'old_' + (realm.index % 4 + 1), realm.id === 'pine' || realm.id === 'salt' ? 179 : 97);
  gene('gene_hair_type', 'hair_' + hair, accent);
  const brow = realm.sex === 'female' ? 'avg_thickness' : 'high_thickness';
  gene('gene_eyebrows_shape', 'avg_spacing_' + brow, 111);
  gene('gene_eyebrows_fullness', 'layer_2_' + brow, morph[2]);
  const eastern = style === 'tgp_chinese';
  gene('eye_accessory', eastern ? 'normal_eyes_asian' : 'normal_eyes', 100);
  gene('eyelashes_accessory', eastern ? 'asian_eyelashes' : 'normal_eyelashes', 123);
  gene('teeth_accessory', 'normal_teeth', 136);
  if (dressed) {
    gene('hairstyles', eastern ? 'tgp_chinese_hairstyles' : style + '_hairstyles_' + hair, accent);
    gene('clothes', style + (style === 'northern' || style === 'mena' ? '_high_nobility_clothes' : '_royalty_clothes'), accent);
    gene('headgear', style + '_royalty', accent);
    gene('legwear', style === 'mena' ? 'mena_nobility_legwear' : 'western_common_legwear', 94);
    gene('beards', realm.sex === 'female' || realm.id === 'frost' ? 'no_beard' :
      eastern ? 'tgp_chinese_beards' : style + (hair === 'curly' ? '_beards_curly' : '_beards_straight'), 157);
  }
  return lines.join('\n');
}

function portraits(realms, put) {
  const dna = [], bookmarks = [];
  for (const realm of realms) {
    dna.push(`tf_dna_${realm.id} = {
	portrait_info = {
		genes = {
			${genes(realm).replaceAll('\n', '\n\t\t\t')}
		}
	}
	enabled = yes
}`);
    bookmarks.push(`tf_bm_${realm.id} = {
	type = ${realm.sex}
	id = ${realm.ruler}
	random_seed = ${realm.ruler * 137 + 97}
	age = ${(realm.age / 100).toFixed(2)}
	genes = {
		${genes(realm, true).replaceAll('\n', '\n\t\t')}
	}
}`);
  }
  put('common/dna_data/tf_sovereigns.txt', dna.join('\n\n') + '\n');
  put('common/bookmark_portraits/tf_sovereigns.txt', bookmarks.join('\n\n') + '\n');
}
module.exports = { genes, portraits };
