// Motifs are vanilla texture identifiers, combined and tinted here. Kingdoms carry
// one main charge and a small paired sign. Cadet territories carry the liege's sign.
const arms = {
  mist: ['12394b', 'd6f7ed', 'f4c368', 'ship_lymphad star_06 anchor moon fish conch_shell swan ship_mast boat jumping_fish bell kamon_wave'],
  pine: ['502329', 'ffdc8e', 'f4eed3', 'kamon_pine axe stag bell wolf_head castle oak_leaf tree falcon arrows_saltire bear_passant carpenter_axe'],
  frost: ['1d2e54', 'eff8ff', '9fdbed', 'anvil smith_hammer bear_head axe_long star_08 spearhead bear_claw tower falcon star_06_pierced crown_small bell'],
  dawn: ['75402c', 'fff1b7', 'ee9965', 'grain rising_sun wheel horse_statant sun star_08 tree oak_leaf tower jumping_fish rosetta_06 swan'],
  reed: ['163f37', 'daf2bd', 'f2c46b', 'lotus_flower fish boat lotus kamon_wave conch_shell snake chalice swan bell grain star_05'],
  glass: ['48285e', 'fff1ef', 'e7b95c', 'conch_shell crescent scales star_08 fish winged_arrow moon sun_frame wheel star_shamash chalice_01 rosetta_08'],
  salt: ['63243d', 'ffe5cb', 'f4c15d', 'scales crown_small chalice crescent falcon star_06 arrow key bell rosetta_04 tower key_st_peter'],
  dusk: ['2a2548', 'ede4ff', 'e9b969', 'norse_raven moon tower eagle_head anchor star_05 sword_simple castle star_07 ship_mast tower_and_wall wings'],
};

const rgb = hex => 'rgb { ' + hex.replace('#', '').match(/../g).map(c => parseInt(c, 16)).join(' ') + ' }';
const instance = (x,y,size) => `instance = { position = { ${x} ${y} } scale = { ${size} ${size} } }`;
function emblem(texture, a, b, placements) {
  return `	colored_emblem = {
		texture = "ce_${texture}.dds"
		color1 = ${rgb(a)}
		color2 = ${rgb(b)}
		color3 = ${rgb(a)}
		${placements.map(p => instance(...p)).join('\n\t\t')}
	}`;
}
module.exports = function heraldry(realm, dynasty) {
  const [dark, pale, metal, names] = arms[realm.id];
  const symbols = names.split(' ');
  const entries = [];
  function shield(id, pattern, base, accent, marks) {
    entries.push(`${id} = {
	pattern = "pattern_${pattern}.dds"
	color1 = ${rgb(base)}
	color2 = ${rgb(accent)}
${marks.join('\n')}
}`);
  }
  shield(realm.kingdom, 'waves_01', dark, realm.color, [
    emblem(symbols[0], pale, metal, [[0.5,0.51,0.67]]),
    emblem(symbols[1], metal, pale, [[0.18,0.17,0.22],[0.82,0.17,0.22]]),
  ]);
  for (let i = 0; i < 12; i++) {
    const bg = ['chief','diagonal_split_01','vertical_split_01','horizontal_split_01'][i%4];
    shield(dynasty + i, bg, dark, realm.color, [
      emblem(symbols[i], pale, metal, [[0.5,0.45,0.64]]),
      emblem(symbols[(i+3)%12], metal, pale, [[0.5,0.8,0.21]]),
    ]);
  }
  for (let d = 1; d <= 4; d++) {
    const sign = symbols[d+1];
    shield(`d_tf_${realm.id}_${d}`, 'chevron_01', dark, realm.color, [
      emblem(sign, metal, pale, [[0.5,0.51,0.7]]),
      emblem(symbols[0], pale, metal, [[0.5,0.13,0.19]]),
    ]);
    for (let c = 1; c <= 4; c++) {
      const pattern = ['bend_01', 'quarter', 'vertical_stripes_01', 'horizontal_bar_01'][c-1];
      shield(`c_tf_${realm.id}_${d}_${c}`, pattern, realm.color, dark, [
        emblem(symbols[(d*4+c+1)%12], pale, metal, [[0.5,0.51,0.63]]),
        emblem(sign, metal, pale, [[0.16,0.15,0.20]]),
      ]);
    }
  }
  return entries.join('\n\n');
};
