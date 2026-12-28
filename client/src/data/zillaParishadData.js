import statesDistrictsData from './india_states_districts.json';
import geographyData from './geography.json';

// Purely urban districts excluded from rural Zilla Parishad counts
const EXCLUDED_URBAN_DISTRICTS = {
  Maharashtra: ['mumbai city', 'mumbai suburban', 'mumbai'],
  Delhi: ['all'],
  Chandigarh: ['chandigarh']
};

// Curated LGD-keyed rural hierarchy for flagship districts (accurate Panchayat Samiti / Block rosters)
const CURATED_ZPS = {
  Maharashtra: {
    stateLgdCode: '27',
    cycle: '2026',
    districts: {
      ahmednagar: {
        lgdCode: '466',
        name: 'Ahmednagar',
        displayAlias: 'Ahilyanagar',
        gramPanchayatCount: 1318,
        leadership: { role: 'Administrator', name: 'District CEO (Z.P.)', status: 'Term Ended' },
        blocks: [
          { lgdCode: '4170', name: 'Akole', gramPanchayatCount: 191 },
          { lgdCode: '4171', name: 'Jamkhed', gramPanchayatCount: 68 },
          { lgdCode: '4172', name: 'Karjat', gramPanchayatCount: 89 },
          { lgdCode: '4173', name: 'Kopargaon', gramPanchayatCount: 79 },
          { lgdCode: '4174', name: 'Nagar', gramPanchayatCount: 109 },
          { lgdCode: '4175', name: 'Nevasa', gramPanchayatCount: 129 },
          { lgdCode: '4176', name: 'Parner', gramPanchayatCount: 115 },
          { lgdCode: '4177', name: 'Pathardi', gramPanchayatCount: 117 },
          { lgdCode: '4178', name: 'Rahata', gramPanchayatCount: 58 },
          { lgdCode: '4179', name: 'Rahuri', gramPanchayatCount: 84 },
          { lgdCode: '4180', name: 'Sangamner', gramPanchayatCount: 141 },
          { lgdCode: '4181', name: 'Shevgaon', gramPanchayatCount: 95 },
          { lgdCode: '4182', name: 'Shrigonda', gramPanchayatCount: 98 },
          { lgdCode: '4183', name: 'Shrirampur', gramPanchayatCount: 55 }
        ]
      },
      pune: {
        lgdCode: '490',
        name: 'Pune',
        gramPanchayatCount: 1386,
        leadership: { role: 'Administrator', name: 'District CEO (Z.P.)', status: 'Term Ended' },
        blocks: [
          { lgdCode: '4375', name: 'Ambegaon', gramPanchayatCount: 106 },
          { lgdCode: '4376', name: 'Baramati', gramPanchayatCount: 100 },
          { lgdCode: '4377', name: 'Bhor', gramPanchayatCount: 147 },
          { lgdCode: '4378', name: 'Daund', gramPanchayatCount: 93 },
          { lgdCode: '4379', name: 'Haveli', gramPanchayatCount: 74 },
          { lgdCode: '4380', name: 'Indapur', gramPanchayatCount: 114 },
          { lgdCode: '4381', name: 'Junnar', gramPanchayatCount: 141 },
          { lgdCode: '4382', name: 'Khed', gramPanchayatCount: 162 },
          { lgdCode: '4383', name: 'Maval', gramPanchayatCount: 103 },
          { lgdCode: '4384', name: 'Mulshi', gramPanchayatCount: 91 },
          { lgdCode: '4385', name: 'Purandar', gramPanchayatCount: 93 },
          { lgdCode: '4386', name: 'Shirur', gramPanchayatCount: 93 },
          { lgdCode: '4387', name: 'Velhe', gramPanchayatCount: 69 }
        ]
      },
      nashik: {
        lgdCode: '485',
        name: 'Nashik',
        gramPanchayatCount: 1384,
        leadership: { role: 'Administrator', name: 'District CEO (Z.P.)', status: 'Term Ended' },
        blocks: [
          { lgdCode: '4325', name: 'Baglan', gramPanchayatCount: 131 },
          { lgdCode: '4326', name: 'Chandwad', gramPanchayatCount: 96 },
          { lgdCode: '4327', name: 'Deola', gramPanchayatCount: 41 },
          { lgdCode: '4328', name: 'Dindori', gramPanchayatCount: 121 },
          { lgdCode: '4329', name: 'Igatpuri', gramPanchayatCount: 96 },
          { lgdCode: '4330', name: 'Kalwan', gramPanchayatCount: 94 },
          { lgdCode: '4331', name: 'Malegaon', gramPanchayatCount: 122 },
          { lgdCode: '4332', name: 'Nandgaon', gramPanchayatCount: 83 },
          { lgdCode: '4333', name: 'Nashik', gramPanchayatCount: 60 },
          { lgdCode: '4334', name: 'Niphad', gramPanchayatCount: 117 },
          { lgdCode: '4335', name: 'Peth', gramPanchayatCount: 74 },
          { lgdCode: '4336', name: 'Sinnar', gramPanchayatCount: 115 },
          { lgdCode: '4337', name: 'Surgana', gramPanchayatCount: 61 },
          { lgdCode: '4338', name: 'Trimbakeshwar', gramPanchayatCount: 80 },
          { lgdCode: '4339', name: 'Yeola', gramPanchayatCount: 93 }
        ]
      }
    }
  }
};

const norm = (s = '') => String(s).toLowerCase().replace(/\s*\([^)]*\)\s*/g, '').replace(/[^a-z0-9]/g, '');

const makeSlugCode = (prefix, state, name, idx) =>
  `${prefix}-${String(state).slice(0, 2).toUpperCase()}-${String(idx + 1).padStart(3, '0')}`;

export function getZpStatesList() {
  return (statesDistrictsData || [])
    .map((s) => s.name)
    .filter((name) => name && !(EXCLUDED_URBAN_DISTRICTS[name]?.includes('all')))
    .sort((a, b) => a.localeCompare(b));
}

function getFallbackUnitsForDistrict(stateName, distName) {
  const geoState = (geographyData || []).find((s) => norm(s.name) === norm(stateName));
  if (!geoState?.districts) return [];
  const target = norm(distName);
  for (const [key, list] of Object.entries(geoState.districts)) {
    if (norm(key) === target || norm(key).includes(target) || target.includes(norm(key))) {
      if (Array.isArray(list)) {
        return list.map((item, idx) => ({
          lgdCode: makeSlugCode('BLK', stateName, item.name, idx),
          name: String(item.name || '').replace(/\s*\((sc|st|gen|bl)\)\s*/gi, '').trim(),
          gramPanchayatCount: null
        }));
      }
    }
  }
  return [];
}

export function getStateZpHierarchy(stateName = 'Maharashtra') {
  const stateObj = (statesDistrictsData || []).find((s) => s.name === stateName);
  const rawDistricts = Array.isArray(stateObj?.districts) ? stateObj.districts : [];
  const excluded = EXCLUDED_URBAN_DISTRICTS[stateName] || [];
  const curatedState = CURATED_ZPS[stateName] || null;

  const ruralDistricts = rawDistricts.filter(
    (d) => !excluded.includes(String(d).toLowerCase().trim())
  );

  const zps = ruralDistricts.map((distName, idx) => {
    const curatedKey = norm(distName);
    const curated = curatedState?.districts?.[curatedKey] || null;
    if (curated) {
      return {
        lgdCode: curated.lgdCode,
        name: curated.name,
        displayAlias: curated.displayAlias || null,
        stateLgdCode: curatedState.stateLgdCode,
        blockCount: curated.blocks.length,
        gramPanchayatCount: curated.gramPanchayatCount,
        cycle: curatedState.cycle || '2026',
        leadership: curated.leadership,
        blocks: curated.blocks,
        isCurated: true
      };
    }

    const fallbackUnits = getFallbackUnitsForDistrict(stateName, distName);
    return {
      lgdCode: makeSlugCode('ZP', stateName, distName, idx),
      name: distName,
      displayAlias: null,
      stateLgdCode: curatedState?.stateLgdCode || `ST-${norm(stateName).slice(0, 3).toUpperCase()}`,
      blockCount: fallbackUnits.length,
      gramPanchayatCount: null,
      cycle: curatedState?.cycle || '2026',
      leadership: {
        role: 'Administrator',
        name: 'District CEO / Pending Roster',
        status: 'Term Ended'
      },
      blocks: fallbackUnits,
      isCurated: false
    };
  });

  zps.sort((a, b) => a.name.localeCompare(b.name));

  return {
    state: stateName,
    stateLgdCode: curatedState?.stateLgdCode || `ST-${norm(stateName).slice(0, 3).toUpperCase()}`,
    zpCount: zps.length,
    zps
  };
}
