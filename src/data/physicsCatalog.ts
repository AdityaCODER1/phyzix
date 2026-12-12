export interface PhysicsChapter {
  id: string;
  classLevel: 11 | 12;
  order: number;
  title: string;
  shortTitle: string;
  unit: string;
  subtopics: string[];
  keywords: string[];
}

export const PHYSICS_CHAPTERS: readonly PhysicsChapter[] = [
  // ===================== CLASS 11 (14 Chapters) =====================
  {
    id: 'units-measurements',
    classLevel: 11,
    order: 1,
    title: 'Units & Measurements',
    shortTitle: 'Units & Errors',
    unit: 'Foundations',
    subtopics: [
      'Dimensional Analysis & Homogeneity',
      'Significant Figures & Rounding',
      'Absolute, Relative & Percentage Error',
      'Vernier Callipers & Screw Gauge',
    ],
    keywords: [
      'units',
      'measurements',
      'dimension',
      'dimensional',
      'vernier',
      'screw gauge',
      'significant figures',
      'percentage error',
      'least count',
    ],
  },
  {
    id: 'motion-straight-line',
    classLevel: 11,
    order: 2,
    title: 'Motion in a Straight Line',
    shortTitle: '1D Kinematics',
    unit: 'Mechanics',
    subtopics: [
      'Position, Velocity & Acceleration Graphs',
      'Uniformly Accelerated Motion Equations',
      'Free Fall & Motion Under Gravity',
      'Calculus-Based Non-Uniform Kinematics',
      '1D Relative Velocity',
    ],
    keywords: [
      'straight line',
      '1d motion',
      'kinematics',
      'free fall',
      'v-t graph',
      'x-t graph',
      'uniform acceleration',
      'stopping distance',
      'rectilinear',
    ],
  },
  {
    id: 'motion-plane',
    classLevel: 11,
    order: 3,
    title: 'Motion in a Plane',
    shortTitle: '2D & Projectiles',
    unit: 'Mechanics',
    subtopics: [
      'Vector Addition, Dot & Cross Products',
      'Ground-to-Ground & Inclined Projectiles',
      'River-Boat & Rain-Man Relative Motion',
      'Uniform & Non-Uniform Circular Kinematics',
    ],
    keywords: [
      'motion in a plane',
      'projectile',
      'vectors',
      'river boat',
      'rain umbrella',
      'trajectory',
      'horizontal range',
      'centripetal acceleration',
      '2d motion',
    ],
  },
  {
    id: 'laws-of-motion',
    classLevel: 11,
    order: 4,
    title: 'Laws of Motion',
    shortTitle: 'Laws of Motion',
    unit: 'Mechanics',
    subtopics: [
      'Free Body Diagrams & Tension',
      'Pulley & Constraint Relations',
      'Friction & Inclined Planes',
      'Circular Dynamics & Banking',
      'Pseudo Forces & Non-Inertial Frames',
    ],
    keywords: [
      'laws of motion',
      'newton',
      'free body',
      'fbd',
      'pulley',
      'tension',
      'friction',
      'incline',
      'inclined plane',
      'banking',
      'pseudo force',
      'normal reaction',
      'atwood',
    ],
  },
  {
    id: 'work-energy-power',
    classLevel: 11,
    order: 5,
    title: 'Work, Energy & Power',
    shortTitle: 'Work & Energy',
    unit: 'Mechanics',
    subtopics: [
      'Work Done by Variable & Spring Forces',
      'Work-Energy Theorem',
      'Conservative Forces & Potential Energy Curves',
      'Vertical Circular Motion',
      'Power, Efficiency & Collisions',
    ],
    keywords: [
      'work',
      'energy',
      'power',
      'work-energy',
      'spring potential',
      'conservative force',
      'vertical circle',
      'collision',
      'restitution',
      'kinetic energy',
    ],
  },
  {
    id: 'rotational-motion',
    classLevel: 11,
    order: 6,
    title: 'System of Particles & Rotational Motion',
    shortTitle: 'Rotational Motion',
    unit: 'Mechanics',
    subtopics: [
      'Centre of Mass & Linear Momentum',
      'Moment of Inertia & Parallel/Perpendicular Axes',
      'Torque & Angular Acceleration',
      'Conservation of Angular Momentum',
      'Pure Rolling on Horizontal & Inclined Planes',
    ],
    keywords: [
      'rotational',
      'rotation',
      'centre of mass',
      'center of mass',
      'moment of inertia',
      'torque',
      'angular momentum',
      'rolling',
      'gyration',
      'rigid body',
    ],
  },
  {
    id: 'gravitation',
    classLevel: 11,
    order: 7,
    title: 'Gravitation',
    shortTitle: 'Gravitation',
    unit: 'Mechanics',
    subtopics: [
      'Universal Law & Variation of g with Altitude/Depth',
      'Gravitational Field & Potential of Shells/Spheres',
      'Escape Velocity & Orbital Velocity',
      'Kepler Laws & Satellite Energy',
    ],
    keywords: [
      'gravitation',
      'gravity',
      'kepler',
      'escape velocity',
      'orbital velocity',
      'satellite',
      'geostationary',
      'gravitational potential',
    ],
  },
  {
    id: 'mechanical-properties-solids',
    classLevel: 11,
    order: 8,
    title: 'Mechanical Properties of Solids',
    shortTitle: 'Elasticity',
    unit: 'Properties of Matter',
    subtopics: [
      'Stress-Strain Curve & Hooke Law',
      'Young, Bulk & Shear Moduli',
      'Elastic Potential Energy Density',
      'Thermal Stress & Poisson Ratio',
    ],
    keywords: [
      'elasticity',
      'solids',
      'young modulus',
      'bulk modulus',
      'shear modulus',
      'stress',
      'strain',
      'poisson',
      'hooke',
    ],
  },
  {
    id: 'mechanical-properties-fluids',
    classLevel: 11,
    order: 9,
    title: 'Mechanical Properties of Fluids',
    shortTitle: 'Fluid Mechanics',
    unit: 'Properties of Matter',
    subtopics: [
      'Hydrostatic Pressure, Pascal & Archimedes Buoyancy',
      'Continuity & Bernoulli Theorem Applications',
      'Viscosity, Stokes Law & Terminal Velocity',
      'Surface Tension, Excess Pressure & Capillarity',
    ],
    keywords: [
      'fluid',
      'fluids',
      'buoyancy',
      'archimedes',
      'bernoulli',
      'viscosity',
      'stokes',
      'terminal velocity',
      'surface tension',
      'capillary',
      'soap bubble',
      'reynolds',
    ],
  },
  {
    id: 'thermal-properties-matter',
    classLevel: 11,
    order: 10,
    title: 'Thermal Properties of Matter',
    shortTitle: 'Thermal & Heat Transfer',
    unit: 'Thermal Physics',
    subtopics: [
      'Thermal Expansion of Solids & Liquids',
      'Calorimetry, Latent Heat & Phase Change',
      'Conduction & Thermal Resistance Networks',
      'Stefan-Boltzmann, Wien Law & Newton Cooling',
    ],
    keywords: [
      'thermal properties',
      'calorimetry',
      'latent heat',
      'thermal expansion',
      'conduction',
      'radiation',
      'stefan',
      'wien',
      'newton cooling',
      'blackbody',
    ],
  },
  {
    id: 'thermodynamics',
    classLevel: 11,
    order: 11,
    title: 'Thermodynamics',
    shortTitle: 'Thermodynamics',
    unit: 'Thermal Physics',
    subtopics: [
      'First Law & Internal Energy',
      'Isothermal, Adiabatic, Isobaric & Isochoric Processes',
      'P-V Indicator Diagrams & Cyclic Work',
      'Carnot Engine, Efficiency & Refrigerators',
      'Polytropic Processes & Molar Heat Capacity',
    ],
    keywords: [
      'thermodynamics',
      'carnot',
      'adiabatic',
      'isothermal',
      'isobaric',
      'isochoric',
      'p-v diagram',
      'heat engine',
      'entropy',
      'first law',
    ],
  },
  {
    id: 'kinetic-theory',
    classLevel: 11,
    order: 12,
    title: 'Kinetic Theory of Gases',
    shortTitle: 'Kinetic Theory',
    unit: 'Thermal Physics',
    subtopics: [
      'Ideal Gas Equation & Pressure Derivation',
      'RMS, Average & Most Probable Molecular Speeds',
      'Degrees of Freedom & Equipartition of Energy',
      'Mean Free Path & Gas Mixtures',
    ],
    keywords: [
      'kinetic theory',
      'ktg',
      'rms speed',
      'degrees of freedom',
      'equipartition',
      'mean free path',
      'maxwell',
      'ideal gas',
      'monoatomic',
      'diatomic',
    ],
  },
  {
    id: 'oscillations',
    classLevel: 11,
    order: 13,
    title: 'Oscillations',
    shortTitle: 'SHM & Oscillations',
    unit: 'Waves & SHM',
    subtopics: [
      'SHM Kinematics, Phase & Phasor Circle',
      'Energy in SHM & Force Law',
      'Spring-Block Combinations (Series & Parallel)',
      'Simple, Compound & Torsional Pendulums',
    ],
    keywords: [
      'oscillation',
      'oscillations',
      'shm',
      'simple harmonic',
      'pendulum',
      'spring block',
      'restoring force',
      'time period',
    ],
  },
  {
    id: 'waves',
    classLevel: 11,
    order: 14,
    title: 'Waves',
    shortTitle: 'Mechanical Waves',
    unit: 'Waves & SHM',
    subtopics: [
      'Progressive Wave Equation & Wave Speed',
      'Superposition, Interference & Beats',
      'Standing Waves on Strings & Sonometer',
      'Organ Pipes (Open & Closed) & Resonance Tube',
      'Doppler Effect in Sound',
    ],
    keywords: [
      'waves',
      'sound wave',
      'standing wave',
      'organ pipe',
      'beats',
      'doppler',
      'sonometer',
      'harmonics',
      'overtone',
      'progressive wave',
    ],
  },

  // ===================== CLASS 12 (15 Chapters) =====================
  {
    id: 'electric-charges-fields',
    classLevel: 12,
    order: 15,
    title: 'Electric Charges & Fields',
    shortTitle: 'Electrostatics I',
    unit: 'Electromagnetism',
    subtopics: [
      'Coulomb Law & Equilibrium of Point Charges',
      'Electric Field Lines & Continuous Charge Distributions',
      'Electric Dipole Field & Torque',
      'Electric Flux & Gauss Law Symmetry',
    ],
    keywords: [
      'electric charge',
      'coulomb',
      'electric field',
      'gauss law',
      'electric flux',
      'electric dipole',
      'electrostatics',
    ],
  },
  {
    id: 'electrostatic-potential-capacitance',
    classLevel: 12,
    order: 16,
    title: 'Electrostatic Potential & Capacitance',
    shortTitle: 'Potential & Capacitors',
    unit: 'Electromagnetism',
    subtopics: [
      'Electrostatic Potential, Equipotential Surfaces & Energy',
      'Conductors, Cavities & Charge Sharing',
      'Parallel-Plate, Spherical & Cylindrical Capacitors',
      'Dielectrics (Battery Connected vs Disconnected)',
      'Capacitor Networks & Energy Loss',
    ],
    keywords: [
      'potential',
      'capacitance',
      'capacitor',
      'dielectric',
      'equipotential',
      'parallel plate',
      'electrostatic energy',
    ],
  },
  {
    id: 'current-electricity',
    classLevel: 12,
    order: 17,
    title: 'Current Electricity',
    shortTitle: 'Current Electricity',
    unit: 'Electromagnetism',
    subtopics: [
      'Drift Velocity, Mobility & Temperature Dependence',
      'Resistor Networks, Symmetry & Kirchhoff Laws',
      'Cells, Internal Resistance & Maximum Power',
      'Wheatstone Bridge, Meter Bridge & Potentiometer',
      'Ammeter, Voltmeter & RC Charging/Discharging',
    ],
    keywords: [
      'current electricity',
      'ohm',
      'resistor',
      'kirchhoff',
      'wheatstone',
      'meter bridge',
      'potentiometer',
      'drift velocity',
      'internal resistance',
      'rc circuit',
      'galvanometer',
    ],
  },
  {
    id: 'moving-charges-magnetism',
    classLevel: 12,
    order: 18,
    title: 'Moving Charges & Magnetism',
    shortTitle: 'Magnetism & Lorentz',
    unit: 'Electromagnetism',
    subtopics: [
      'Biot-Savart Law (Straight Wire, Arc & Loop)',
      'Ampere Circuital Law, Solenoid & Toroid',
      'Lorentz Force, Helical Path & Velocity Selector',
      'Force Between Parallel Currents & Torque on Loop',
      'Moving Coil Galvanometer Conversion',
    ],
    keywords: [
      'moving charges',
      'magnetism',
      'biot-savart',
      'ampere',
      'lorentz',
      'solenoid',
      'cyclotron',
      'magnetic force',
      'toroid',
      'magnetic dipole',
    ],
  },
  {
    id: 'magnetism-matter',
    classLevel: 12,
    order: 19,
    title: 'Magnetism & Matter',
    shortTitle: 'Magnetic Materials',
    unit: 'Electromagnetism',
    subtopics: [
      'Bar Magnet Field, Potential Energy & Oscillation',
      'Magnetic Susceptibility, Permeability & Intensity',
      'Diamagnetic, Paramagnetic & Ferromagnetic Materials',
      'Curie Law & Hysteresis Loop',
    ],
    keywords: [
      'magnetism and matter',
      'bar magnet',
      'diamagnetic',
      'paramagnetic',
      'ferromagnetic',
      'susceptibility',
      'curie',
      'hysteresis',
    ],
  },
  {
    id: 'electromagnetic-induction',
    classLevel: 12,
    order: 20,
    title: 'Electromagnetic Induction',
    shortTitle: 'EMI',
    unit: 'Electromagnetism',
    subtopics: [
      'Faraday Law & Lenz Law Polarity',
      'Motional EMF in Sliding & Rotating Rods',
      'Induced Electric Field & Eddy Currents',
      'Self-Inductance, Mutual Inductance & LR Growth/Decay',
    ],
    keywords: [
      'electromagnetic induction',
      'emi',
      'faraday',
      'lenz',
      'motional emf',
      'self inductance',
      'mutual inductance',
      'inductor',
      'lr circuit',
    ],
  },
  {
    id: 'alternating-current',
    classLevel: 12,
    order: 21,
    title: 'Alternating Current',
    shortTitle: 'AC Circuits',
    unit: 'Electromagnetism',
    subtopics: [
      'RMS/Average Values & Phasor Diagrams',
      'Pure R, L, C & Series LCR Impedance',
      'Resonance, Quality Factor & Bandwidth',
      'Power Factor, Wattless Current & Transformers',
    ],
    keywords: [
      'alternating current',
      'ac circuit',
      'lcr',
      'impedance',
      'reactance',
      'resonance',
      'power factor',
      'transformer',
      'phasor',
    ],
  },
  {
    id: 'electromagnetic-waves',
    classLevel: 12,
    order: 22,
    title: 'Electromagnetic Waves',
    shortTitle: 'EM Waves',
    unit: 'Electromagnetism',
    subtopics: [
      'Displacement Current & Maxwell Equations',
      'Transverse E-B Relations & Poynting Vector',
      'Radiation Pressure & Energy Density',
      'Electromagnetic Spectrum & Wavelength Ranges',
    ],
    keywords: [
      'electromagnetic waves',
      'em wave',
      'displacement current',
      'maxwell',
      'poynting',
      'radiation pressure',
      'spectrum',
    ],
  },
  {
    id: 'ray-optics',
    classLevel: 12,
    order: 23,
    title: 'Ray Optics & Optical Instruments',
    shortTitle: 'Ray Optics',
    unit: 'Optics',
    subtopics: [
      'Spherical Mirrors & Lateral/Longitudinal Magnification',
      'Refraction, Apparent Depth & Total Internal Reflection',
      'Prism Deviation, Minimum Deviation & Dispersion',
      'Lens Maker Formula, Lens Combinations & Silvered Lens',
      'Microscopes & Astronomical Telescopes',
    ],
    keywords: [
      'ray optics',
      'mirror',
      'lens',
      'refraction',
      'snell',
      'total internal reflection',
      'tir',
      'prism',
      'microscope',
      'telescope',
      'focal length',
    ],
  },
  {
    id: 'wave-optics',
    classLevel: 12,
    order: 24,
    title: 'Wave Optics',
    shortTitle: 'Wave Optics',
    unit: 'Optics',
    subtopics: [
      'Huygens Principle & Coherent Superposition',
      'Young Double Slit Experiment (YDSE) & Thin Slab Shift',
      'Single-Slit Fraunhofer Diffraction',
      'Polarization, Malus Law & Brewster Angle',
    ],
    keywords: [
      'wave optics',
      'ydse',
      'young double slit',
      'interference',
      'fringe width',
      'diffraction',
      'polarization',
      'malus',
      'brewster',
    ],
  },
  {
    id: 'dual-nature',
    classLevel: 12,
    order: 25,
    title: 'Dual Nature of Radiation & Matter',
    shortTitle: 'Dual Nature',
    unit: 'Modern Physics',
    subtopics: [
      'Photoelectric Effect & Einstein Equation',
      'Stopping Potential, Photocurrent & Intensity Graphs',
      'Photon Momentum & Radiation Force',
      'de Broglie Wavelength of Particles & Accelerated Charges',
    ],
    keywords: [
      'dual nature',
      'photoelectric',
      'work function',
      'stopping potential',
      'photon',
      'de broglie',
      'matter wave',
      'threshold frequency',
    ],
  },
  {
    id: 'atoms',
    classLevel: 12,
    order: 26,
    title: 'Atoms',
    shortTitle: 'Atomic Physics',
    unit: 'Modern Physics',
    subtopics: [
      'Rutherford Scattering & Distance of Closest Approach',
      'Bohr Model Radii, Velocity & Energy Levels',
      'Hydrogen Spectral Series (Lyman, Balmer, Paschen)',
      'Atomic Excitation, Recoil & X-Ray Cutoff Wavelength',
    ],
    keywords: [
      'atoms',
      'bohr',
      'hydrogen spectrum',
      'lyman',
      'balmer',
      'rutherford',
      'closest approach',
      'rydberg',
      'x-ray',
    ],
  },
  {
    id: 'nuclei',
    classLevel: 12,
    order: 27,
    title: 'Nuclei',
    shortTitle: 'Nuclear Physics',
    unit: 'Modern Physics',
    subtopics: [
      'Nuclear Radius, Density & Mass Defect',
      'Binding Energy per Nucleon & Stability',
      'Q-Value of Nuclear Fission & Fusion Reactions',
      'Radioactive Decay Law, Half-Life & Activity',
    ],
    keywords: [
      'nuclei',
      'nuclear',
      'binding energy',
      'mass defect',
      'fission',
      'fusion',
      'radioactive',
      'half-life',
      'alpha decay',
      'beta decay',
    ],
  },
  {
    id: 'semiconductors',
    classLevel: 12,
    order: 28,
    title: 'Semiconductor Electronics',
    shortTitle: 'Semiconductors',
    unit: 'Modern Physics',
    subtopics: [
      'Intrinsic/Extrinsic Bands & Carrier Concentration',
      'p-n Junction Diode Forward/Reverse Bias & Rectifiers',
      'Zener Diode Voltage Regulator, LED & Photodiode',
      'Boolean Algebra & Logic Gates (AND, OR, NOT, NAND, NOR, XOR)',
    ],
    keywords: [
      'semiconductor',
      'diode',
      'p-n junction',
      'rectifier',
      'zener',
      'logic gate',
      'nand',
      'nor',
      'xor',
      'transistor',
      'truth table',
    ],
  },
  {
    id: 'experimental-physics',
    classLevel: 12,
    order: 29,
    title: 'Experimental Skills & Lab Physics',
    shortTitle: 'Experimental Skills',
    unit: 'Practical Physics',
    subtopics: [
      'Spherometer, Travelling Microscope & Parallax',
      'Surface Tension, Young Modulus & Resonance Column Labs',
      'Metre Bridge, Post-Office Box & Diode Characteristic Graphs',
      'Error Propagation in Experimental Readings',
    ],
    keywords: [
      'experimental',
      'spherometer',
      'travelling microscope',
      'parallax',
      'post office box',
      'resonance column',
      'lab experiment',
    ],
  },
];

export const CHAPTER_BY_ID: Readonly<Record<string, PhysicsChapter>> =
  Object.fromEntries(PHYSICS_CHAPTERS.map((ch) => [ch.id, ch]));

export const CLASS_11_CHAPTERS = PHYSICS_CHAPTERS.filter(
  (ch) => ch.classLevel === 11,
);

export const CLASS_12_CHAPTERS = PHYSICS_CHAPTERS.filter(
  (ch) => ch.classLevel === 12,
);

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Deterministically maps an arbitrary chapter title, alias, or question stem
 * onto one of the canonical NCERT chapter IDs in PHYSICS_CHAPTERS.
 */
export function matchChapterId(
  rawChapter?: string,
  questionText?: string,
): string {
  if (rawChapter) {
    const trimmed = rawChapter.trim();
    if (CHAPTER_BY_ID[trimmed]) {
      return trimmed;
    }

    const normChapter = normalizeText(trimmed);

    // Exact or strong substring match against title / shortTitle / id
    for (const chapter of PHYSICS_CHAPTERS) {
      const normTitle = normalizeText(chapter.title);
      const normShort = normalizeText(chapter.shortTitle);
      const normId = normalizeText(chapter.id.replace(/-/g, ' '));
      if (
        normChapter === normTitle ||
        normChapter === normShort ||
        normChapter === normId ||
        normChapter.includes(normTitle) ||
        normTitle.includes(normChapter)
      ) {
        if (normChapter.length >= 4) {
          return chapter.id;
        }
      }
    }

    // Score keyword matches on rawChapter first
    let bestId = '';
    let bestScore = 0;
    for (const chapter of PHYSICS_CHAPTERS) {
      let score = 0;
      for (const kw of chapter.keywords) {
        if (normChapter.includes(normalizeText(kw))) {
          score += kw.length >= 8 ? 3 : 2;
        }
      }
      if (score > bestScore) {
        bestScore = score;
        bestId = chapter.id;
      }
    }
    if (bestId && bestScore >= 2) {
      return bestId;
    }
  }

  // Fallback: infer from questionText keywords
  if (questionText) {
    const normText = normalizeText(questionText);
    let bestId = '';
    let bestScore = 0;
    for (const chapter of PHYSICS_CHAPTERS) {
      let score = 0;
      for (const kw of chapter.keywords) {
        if (normText.includes(normalizeText(kw))) {
          score += kw.length >= 8 ? 3 : 2;
        }
      }
      if (score > bestScore) {
        bestScore = score;
        bestId = chapter.id;
      }
    }
    if (bestId && bestScore >= 2) {
      return bestId;
    }
  }

  return 'laws-of-motion';
}
