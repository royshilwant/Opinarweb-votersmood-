import yogiImg from '../assets/leaders/yogi-adityanath.jpg';
import akhileshImg from '../assets/leaders/akhilesh-yadav.jpg';
import bhagwantImg from '../assets/leaders/bhagwant-mann.jpg';
import partapImg from '../assets/leaders/partap-singh-bajwa.jpg';
import pushkarImg from '../assets/leaders/pushkar-dhami.jpg';
import yashpalImg from '../assets/leaders/yashpal-arya.jpg';

export const DEFAULT_2027_BASELINES = {
  state_up: { left: 6420, right: 4310 },
  state_punjab: { left: 5840, right: 4190 },
  state_uttarakhand: { left: 5470, right: 3620 },
  state_manipur: { left: 4930, right: 3410 },
  state_goa: { left: 5180, right: 3390 },
  entry_candidate_vs_candidate: { left: 6280, right: 4170 },
  entry_bjp_vs_sp: { left: 6150, right: 4420 }
};

export const ELECTIONS_2027 = [
  {
    id: 'up',
    state: 'Uttar Pradesh',
    expectedWindow: 'February / March 2027',
    assemblySeats: 403,
    termEnds: '22 May 2027',
    incumbentGov: 'Bharatiya Janata Party',
    defaultMeterValue: 0,
    urlParamAliases: ['up_meter'],
    incumbent: {
      id: 'up-incumbent',
      name: 'Yogi Adityanath',
      role: 'Incumbent CM',
      party: 'BJP',
      imageUrl: yogiImg
    },
    lop: {
      id: 'up-lop',
      name: 'Akhilesh Yadav',
      role: 'Opposition Face',
      party: 'SP',
      imageUrl: akhileshImg
    }
  },
  {
    id: 'punjab',
    state: 'Punjab',
    expectedWindow: 'February / March 2027',
    assemblySeats: 117,
    termEnds: '16 March 2027',
    incumbentGov: 'Aam Aadmi Party',
    defaultMeterValue: 0,
    urlParamAliases: ['punjab_meter', 'pb_meter'],
    incumbent: {
      id: 'pb-incumbent',
      name: 'Bhagwant Singh Mann',
      role: 'Incumbent CM',
      party: 'AAP',
      imageUrl: bhagwantImg
    },
    lop: {
      id: 'pb-lop',
      name: 'Partap Singh Bajwa',
      role: 'Leader of Opposition',
      party: 'INC',
      imageUrl: partapImg
    }
  },
  {
    id: 'uttarakhand',
    state: 'Uttarakhand',
    expectedWindow: 'February / March 2027',
    assemblySeats: 70,
    termEnds: '28 March 2027',
    incumbentGov: 'Bharatiya Janata Party',
    defaultMeterValue: 0,
    urlParamAliases: ['uttarakhand_meter', 'uk_meter'],
    incumbent: {
      id: 'uk-incumbent',
      name: 'Pushkar Singh Dhami',
      role: 'Incumbent CM',
      party: 'BJP',
      imageUrl: pushkarImg
    },
    lop: {
      id: 'uk-lop',
      name: 'Yashpal Arya',
      role: 'Leader of Opposition',
      party: 'INC',
      imageUrl: yashpalImg
    }
  },
  {
    id: 'manipur',
    state: 'Manipur',
    expectedWindow: 'February / March 2027',
    assemblySeats: 60,
    termEnds: '13 March 2027',
    incumbentGov: 'Bharatiya Janata Party',
    defaultMeterValue: 0,
    urlParamAliases: ['manipur_meter', 'mn_meter'],
    incumbent: {
      id: 'mn-incumbent',
      name: 'Yumnam Khemchand Singh',
      role: 'Incumbent CM',
      party: 'BJP',
      imageUrl: null
    },
    lop: {
      id: 'mn-lop',
      name: 'Leader of Opposition',
      role: 'LOP Placeholder',
      party: 'Opposition',
      imageUrl: null
    }
  },
  {
    id: 'goa',
    state: 'Goa',
    expectedWindow: 'February / March 2027',
    assemblySeats: 40,
    termEnds: '14 March 2027',
    incumbentGov: 'Bharatiya Janata Party',
    defaultMeterValue: 0,
    urlParamAliases: ['goa_meter', 'ga_meter'],
    incumbent: {
      id: 'ga-incumbent',
      name: 'Pramod Sawant',
      role: 'Incumbent CM',
      party: 'BJP',
      imageUrl: null
    },
    lop: {
      id: 'ga-lop',
      name: 'Leader of Opposition',
      role: 'LOP Placeholder',
      party: 'INC / Opposition',
      imageUrl: null
    }
  }
];
