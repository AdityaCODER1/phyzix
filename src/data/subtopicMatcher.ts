import { CHAPTER_BY_ID, PHYSICS_CHAPTERS } from './physicsCatalog';
import type { PhysicsQuestion } from '../types/models';

/**
 * Curated physics alias/keyword dictionary covering all 29 chapters and all 127 preset subtopics.
 * Used for deterministic subtopic matching, British/American spelling tolerance, coaching terminology
 * resolution, and stem-based disambiguation.
 */
export const SUBTOPIC_ALIASES: Readonly<
  Record<string, Readonly<Record<string, readonly string[]>>>
> = {
  'units-measurements': {
    'Dimensional Analysis & Homogeneity': [
      'dimension',
      'dimensions',
      'dimensional formula',
      'dimensional analysis',
      'homogeneity',
      'si unit',
      'si units',
      'fundamental units',
      'derived units',
      'planck constant',
      'unit conversion',
      'dimensionless',
    ],
    'Significant Figures & Rounding': [
      'significant figure',
      'significant figures',
      'significant digit',
      'rounding',
      'order of magnitude',
      'precision',
      'accuracy',
    ],
    'Absolute, Relative & Percentage Error': [
      'error',
      'errors',
      'error analysis',
      'percentage error',
      'relative error',
      'absolute error',
      'fractional error',
      'combination of errors',
      'propagation of error',
      'uncertainty',
    ],
    'Vernier Callipers & Screw Gauge': [
      'vernier',
      'vernier caliper',
      'vernier calipers',
      'screw gauge',
      'micrometer',
      'pitch',
      'least count',
      'zero error',
      'main scale',
      'circular scale',
    ],
  },
  'motion-straight-line': {
    'Position, Velocity & Acceleration Graphs': [
      'graph',
      'graphs',
      'v-t graph',
      'x-t graph',
      'a-t graph',
      's-t graph',
      'velocity time',
      'position time',
      'displacement time',
      'acceleration time',
      'slope',
      'area under curve',
    ],
    'Uniformly Accelerated Motion Equations': [
      'equation of motion',
      'equations of motion',
      'uniform acceleration',
      'constant acceleration',
      'stopping distance',
      'nth second',
      'average velocity',
      'average speed',
      'kinematic equations',
      'rectilinear',
    ],
    'Free Fall & Motion Under Gravity': [
      'free fall',
      'gravity',
      'vertically upward',
      'vertically downward',
      'dropped from',
      'tower',
      'balloon',
      'thrown vertically',
      'maximum height',
      'galileo odd number',
    ],
    'Calculus-Based Non-Uniform Kinematics': [
      'calculus',
      'non uniform',
      'variable acceleration',
      'differentiation',
      'integration',
      'instantaneous velocity',
      'instantaneous acceleration',
      'dv/dt',
      'dx/dt',
      'v dv/dx',
      'retardation proportional',
    ],
    '1D Relative Velocity': [
      'relative velocity',
      'relative motion',
      'overtaking',
      'two trains',
      'passing',
      'chasing',
      'meeting point',
      'collision in 1d',
      'escalator',
    ],
  },
  'motion-plane': {
    'Vector Addition, Dot & Cross Products': [
      'vector',
      'vectors',
      'dot product',
      'scalar product',
      'cross product',
      'vector product',
      'unit vector',
      'resultant',
      'parallelogram law',
      'triangle law',
      'resolution of vectors',
      'orthogonal',
    ],
    'Ground-to-Ground & Inclined Projectiles': [
      'projectile',
      'projectiles',
      'oblique projectile',
      'horizontal projectile',
      'inclined plane projectile',
      'trajectory',
      'range',
      'horizontal range',
      'time of flight',
      'angle of projection',
    ],
    'River-Boat & Rain-Man Relative Motion': [
      'river boat',
      'river swimmer',
      'rain man',
      'rain umbrella',
      'shortest path',
      'shortest time',
      'minimum drift',
      'relative motion in 2d',
      '2d relative',
      'wind airplane',
      'closest approach',
    ],
    'Uniform & Non-Uniform Circular Kinematics': [
      'circular kinematics',
      'uniform circular',
      'non uniform circular',
      'centripetal acceleration',
      'tangential acceleration',
      'angular velocity',
      'angular acceleration',
      'radial acceleration',
      'ucm',
    ],
  },
  'laws-of-motion': {
    'Free Body Diagrams & Tension': [
      'fbd',
      'free body',
      'newton law',
      'newton first',
      'newton second',
      'newton third',
      'nlm',
      'tension',
      'normal reaction',
      'normal force',
      'equilibrium',
      'lami theorem',
      'connected blocks',
      'spring balance',
      'spring cutting',
      'impulse',
      'momentum',
      'rocket propulsion',
      'variable mass',
    ],
    'Pulley & Constraint Relations': [
      'pulley',
      'pulleys',
      'atwood',
      'atwood machine',
      'constraint',
      'string constraint',
      'wedge constraint',
      'movable pulley',
      'pulley block',
      'hanging mass',
      'virtual work',
    ],
    'Friction & Inclined Planes': [
      'friction',
      'static friction',
      'kinetic friction',
      'limiting friction',
      'rolling friction',
      'incline',
      'inclined plane',
      'rough incline',
      'rough surface',
      'angle of repose',
      'angle of friction',
      'block on block',
      'two block',
      'coefficient of friction',
      'chain on table',
    ],
    'Circular Dynamics & Banking': [
      'circular dynamics',
      'banking',
      'banked road',
      'conical pendulum',
      'death well',
      'rotor',
      'turning on road',
      'skidding',
      'centripetal force',
      'circular track',
      'cyclist bending',
    ],
    'Pseudo Forces & Non-Inertial Frames': [
      'pseudo force',
      'non inertial',
      'accelerated frame',
      'lift',
      'elevator',
      'apparent weight',
      'centrifugal',
      'accelerating wedge',
      'accelerating car',
      'pendulum in car',
    ],
  },
  'work-energy-power': {
    'Work Done by Variable & Spring Forces': [
      'work done',
      'constant force',
      'variable force',
      'spring force',
      'hooke',
      'spring energy',
      'elongation',
      'compression',
      'force displacement graph',
      'area under f-x',
    ],
    'Work-Energy Theorem': [
      'work energy theorem',
      'work-energy',
      'wep',
      'kinetic energy',
      'stopping work',
      'change in kinetic energy',
      'chain sliding',
    ],
    'Conservative Forces & Potential Energy Curves': [
      'conservative force',
      'non conservative',
      'potential energy',
      'potential curve',
      'u-x graph',
      'stable equilibrium',
      'unstable equilibrium',
      'neutral equilibrium',
      'mechanical energy conservation',
      'conservation of energy',
    ],
    'Vertical Circular Motion': [
      'vertical circle',
      'vertical circular',
      'loop the loop',
      'looping the loop',
      'lowest point',
      'highest point',
      'slack string',
      'minimum velocity to complete',
      'hemisphere sliding',
    ],
    'Power, Efficiency & Collisions': [
      'power',
      'average power',
      'instantaneous power',
      'pump',
      'efficiency',
      'collision',
      'collisions',
      'elastic collision',
      'inelastic collision',
      'oblique collision',
      'restitution',
      'coefficient of restitution',
      'ballistic pendulum',
      'rebound',
    ],
  },
  'rotational-motion': {
    'Centre of Mass & Linear Momentum': [
      'center of mass',
      'com',
      'cavity',
      'linear momentum',
      'conservation of momentum',
      'explosion',
      'recoil',
      'two particle system',
      'boat man',
      'shift of center of mass',
    ],
    'Moment of Inertia & Parallel/Perpendicular Axes': [
      'moment of inertia',
      'moi',
      'parallel axis',
      'perpendicular axis',
      'radius of gyration',
      'gyration',
      'ring',
      'disc',
      'disk',
      'hollow sphere',
      'solid sphere',
      'rod',
      'lamina',
      'cavity moi',
    ],
    'Torque & Angular Acceleration': [
      'torque',
      'couple',
      'angular acceleration',
      'rotational equilibrium',
      'toppling',
      'hinge force',
      'ladder',
      'rotational dynamics',
      'pulley with mass',
      'rotational kinematics',
    ],
    'Conservation of Angular Momentum': [
      'angular momentum',
      'angular impulse',
      'turntable',
      'ballet',
      'rotating platform',
      'bullet hitting rod',
      'rod collision',
      'instantaneous axis',
    ],
    'Pure Rolling on Horizontal & Inclined Planes': [
      'rolling',
      'pure rolling',
      'rolling without slipping',
      'rolling with slipping',
      'rolling friction',
      'rolling on incline',
      'rotational kinetic energy',
      'rolling kinetic energy',
      'spool',
      'yo-yo',
    ],
  },
  gravitation: {
    'Universal Law & Variation of g with Altitude/Depth': [
      'universal law',
      'newton gravitation',
      'gravitational force',
      'variation of g',
      'altitude',
      'depth',
      'height',
      'latitude',
      'rotation of earth',
      'acceleration due to gravity',
      'cavendish',
    ],
    'Gravitational Field & Potential of Shells/Spheres': [
      'gravitational field',
      'field intensity',
      'gravitational potential',
      'potential energy',
      'spherical shell',
      'solid sphere',
      'cavity gravitation',
      'null point',
      'self energy',
    ],
    'Escape Velocity & Orbital Velocity': [
      'escape velocity',
      'escape speed',
      'orbital velocity',
      'orbital speed',
      'parking orbit',
      'geostationary',
      'polar satellite',
      'projection velocity',
      'maximum height from earth',
    ],
    'Kepler Laws & Satellite Energy': [
      'kepler',
      'kepler law',
      'areal velocity',
      'time period',
      'elliptical orbit',
      'perigee',
      'apogee',
      'perihelion',
      'aphelion',
      'satellite energy',
      'binding energy',
      'binary star',
      'weightlessness',
    ],
  },
  'mechanical-properties-solids': {
    'Stress-Strain Curve & Hooke Law': [
      'stress',
      'strain',
      'hooke law',
      'stress strain curve',
      'elastic limit',
      'yield point',
      'breaking stress',
      'tensile strength',
      'ductile',
      'brittle',
      'elastomer',
      'hysteresis',
    ],
    'Young, Bulk & Shear Moduli': [
      'young modulus',
      'bulk modulus',
      'shear modulus',
      'modulus of rigidity',
      'compressibility',
      'elongation',
      'wire stretching',
      'own weight elongation',
      'composite wire',
      'twisting',
    ],
    'Elastic Potential Energy Density': [
      'elastic energy',
      'elastic potential energy',
      'energy density',
      'strain energy',
      'work done in stretching',
    ],
    'Thermal Stress & Poisson Ratio': [
      'thermal stress',
      'thermal strain',
      'poisson ratio',
      'lateral strain',
      'longitudinal strain',
      'relation between elastic constants',
      'clamped rod',
    ],
  },
  'mechanical-properties-fluids': {
    'Hydrostatic Pressure, Pascal & Archimedes Buoyancy': [
      'hydrostatic',
      'pressure',
      'pascal law',
      'hydraulic lift',
      'manometer',
      'barometer',
      'u-tube',
      'buoyancy',
      'archimedes',
      'upthrust',
      'floating',
      'flotation',
      'apparent weight in liquid',
      'accelerated container',
      'rotating liquid',
    ],
    'Continuity & Bernoulli Theorem Applications': [
      'continuity',
      'bernoulli',
      'venturimeter',
      'torricelli',
      'efflux',
      'velocity of efflux',
      'orifice',
      'siphon',
      'magnus effect',
      'aerofoil',
      'pitot tube',
      'streamline',
      'fluid dynamics',
    ],
    'Viscosity, Stokes Law & Terminal Velocity': [
      'viscosity',
      'viscous force',
      'newton viscosity',
      'stokes law',
      'terminal velocity',
      'poiseuille',
      'reynolds number',
      'turbulent',
      'laminar',
      'velocity gradient',
    ],
    'Surface Tension, Excess Pressure & Capillarity': [
      'surface tension',
      'surface energy',
      'excess pressure',
      'soap bubble',
      'liquid drop',
      'coalescing drops',
      'capillarity',
      'capillary rise',
      'jurdine',
      'angle of contact',
      'meniscus',
      'wetting',
    ],
  },
  'thermal-properties-matter': {
    'Thermal Expansion of Solids & Liquids': [
      'thermal expansion',
      'linear expansion',
      'areal expansion',
      'volumetric expansion',
      'bimetallic strip',
      'pendulum clock',
      'anomalous expansion',
      'apparent expansion',
      'thermometry',
      'temperature scale',
      'celsius fahrenheit',
    ],
    'Calorimetry, Latent Heat & Phase Change': [
      'calorimetry',
      'specific heat',
      'latent heat',
      'phase change',
      'mixing',
      'ice water',
      'steam water',
      'water equivalent',
      'melting',
      'boiling',
      'triple point',
    ],
    'Conduction & Thermal Resistance Networks': [
      'conduction',
      'thermal conductivity',
      'thermal resistance',
      'steady state',
      'temperature gradient',
      'series parallel rods',
      'junction temperature',
      'ice formation on lake',
      'searle',
      'convection',
    ],
    'Stefan-Boltzmann, Wien Law & Newton Cooling': [
      'radiation',
      'stefan',
      'stefan boltzmann',
      'wien',
      'wien displacement',
      'newton cooling',
      'newton law of cooling',
      'kirchhoff radiation',
      'blackbody',
      'black body',
      'emissivity',
      'solar constant',
    ],
  },
  thermodynamics: {
    'First Law & Internal Energy': [
      'first law',
      'internal energy',
      'zeroth law',
      'heat supplied',
      'work done by gas',
      'state function',
      'path function',
      'mayer relation',
      'cp cv',
    ],
    'Isothermal, Adiabatic, Isobaric & Isochoric Processes': [
      'isothermal',
      'adiabatic',
      'isobaric',
      'isochoric',
      'thermodynamic process',
      'thermodynamic processes',
      'free expansion',
      'bulk modulus of gas',
      'slope of adiabatic',
    ],
    'P-V Indicator Diagrams & Cyclic Work': [
      'p-v diagram',
      'pv diagram',
      'indicator diagram',
      'cyclic process',
      'cyclic work',
      'area of loop',
      'p-t graph',
      'v-t graph',
      'graph conversion',
    ],
    'Carnot Engine, Efficiency & Refrigerators': [
      'carnot',
      'carnot engine',
      'carnot cycle',
      'heat engine',
      'efficiency',
      'refrigerator',
      'heat pump',
      'cop',
      'coefficient of performance',
      'second law',
      'entropy',
    ],
    'Polytropic Processes & Molar Heat Capacity': [
      'polytropic',
      'molar heat capacity',
      'molar specific heat',
      'pv^n',
      'process heat capacity',
    ],
  },
  'kinetic-theory': {
    'Ideal Gas Equation & Pressure Derivation': [
      'ideal gas',
      'gas law',
      'boyle',
      'charles',
      'gay lussac',
      'avogadro',
      'dalton partial pressure',
      'pressure of ideal gas',
      'kinetic pressure',
      'real gas',
      'van der waals',
    ],
    'RMS, Average & Most Probable Molecular Speeds': [
      'rms',
      'rms speed',
      'root mean square',
      'average speed',
      'mean speed',
      'most probable speed',
      'maxwell distribution',
      'maxwell boltzmann',
      'molecular speed',
      'molecular velocity',
    ],
    'Degrees of Freedom & Equipartition of Energy': [
      'degrees of freedom',
      'degree of freedom',
      'equipartition',
      'monoatomic',
      'diatomic',
      'polyatomic',
      'triatomic',
      'gamma',
      'specific heat of gas',
      'translational kinetic energy',
    ],
    'Mean Free Path & Gas Mixtures': [
      'mean free path',
      'collision frequency',
      'gas mixture',
      'mixture of gases',
      'equivalent gamma',
      'graham diffusion',
      'effusion',
    ],
  },
  oscillations: {
    'SHM Kinematics, Phase & Phasor Circle': [
      'shm kinematics',
      'shm equation',
      'simple harmonic',
      'phase',
      'phase difference',
      'phasor',
      'amplitude',
      'velocity acceleration in shm',
      'superposition of shm',
      'lissajous',
      'damped',
      'forced oscillation',
      'resonance',
    ],
    'Energy in SHM & Force Law': [
      'energy in shm',
      'kinetic energy in shm',
      'potential energy in shm',
      'total energy shm',
      'force law',
      'restoring force',
      'differential equation of shm',
    ],
    'Spring-Block Combinations (Series & Parallel)': [
      'spring block',
      'spring mass',
      'series parallel spring',
      'cutting of spring',
      'reduced mass',
      'two block spring',
      'spring pendulum',
      'equivalent spring constant',
    ],
    'Simple, Compound & Torsional Pendulums': [
      'pendulum',
      'simple pendulum',
      'second pendulum',
      'seconds pendulum',
      'compound pendulum',
      'physical pendulum',
      'torsional pendulum',
      'tunnel through earth',
      'u-tube shm',
      'floating cylinder shm',
      'angular shm',
      'pendulum in lift',
    ],
  },
  waves: {
    'Progressive Wave Equation & Wave Speed': [
      'progressive wave',
      'travelling wave',
      'traveling wave',
      'wave equation',
      'wave speed',
      'speed on string',
      'speed of sound',
      'newton laplace',
      'particle velocity',
      'wave intensity',
      'loudness',
      'decibel',
      'transverse',
      'longitudinal',
    ],
    'Superposition, Interference & Beats': [
      'superposition',
      'interference of sound',
      'beats',
      'beat frequency',
      'tuning fork',
      'waxing',
      'filing',
      'quincke tube',
      'phase difference',
    ],
    'Standing Waves on Strings & Sonometer': [
      'standing wave',
      'stationary wave',
      'string',
      'stretched string',
      'sonometer',
      'melde',
      'nodes',
      'antinodes',
      'harmonics on string',
      'overtone',
      'reflection of wave',
    ],
    'Organ Pipes (Open & Closed) & Resonance Tube': [
      'organ pipe',
      'open pipe',
      'closed pipe',
      'air column',
      'resonance tube',
      'resonance column',
      'end correction',
      'kundt tube',
    ],
    'Doppler Effect in Sound': [
      'doppler',
      'doppler effect',
      'apparent frequency',
      'moving source',
      'moving observer',
      'echo',
      'wall reflection',
      'shock wave',
      'mach number',
    ],
  },
  'electric-charges-fields': {
    'Coulomb Law & Equilibrium of Point Charges': [
      'coulomb',
      'coulomb law',
      'point charge',
      'quantization',
      'charging',
      'induction',
      'equilibrium of charges',
      'null point',
      'pendulum charge',
      'electrostatic force',
    ],
    'Electric Field Lines & Continuous Charge Distributions': [
      'electric field',
      'field lines',
      'continuous charge',
      'ring',
      'disc',
      'disk',
      'rod',
      'arc',
      'infinite sheet',
      'line charge',
      'motion of charge in electric field',
    ],
    'Electric Dipole Field & Torque': [
      'dipole',
      'electric dipole',
      'dipole moment',
      'axial',
      'equatorial',
      'torque on dipole',
      'dipole oscillation',
      'dipole potential energy',
      'non uniform field dipole',
    ],
    'Electric Flux & Gauss Law Symmetry': [
      'flux',
      'electric flux',
      'gauss law',
      'gaussian surface',
      'solid angle',
      'cube flux',
      'hemisphere flux',
      'spherical shell',
      'cavity field',
      'charged cylinder',
    ],
  },
  'electrostatic-potential-capacitance': {
    'Electrostatic Potential, Equipotential Surfaces & Energy': [
      'electric potential',
      'electrostatic potential',
      'potential difference',
      'equipotential',
      'potential gradient',
      'relation between e and v',
      'electrostatic potential energy',
      'work done in moving charge',
      'self energy',
    ],
    'Conductors, Cavities & Charge Sharing': [
      'conductor',
      'conductors',
      'cavity',
      'earthing',
      'grounding',
      'charge distribution',
      'concentric shells',
      'charge sharing',
      'common potential',
      'electrostatic shielding',
      'electrostatic pressure',
      'soap bubble charge',
    ],
    'Parallel-Plate, Spherical & Cylindrical Capacitors': [
      'parallel plate',
      'spherical capacitor',
      'cylindrical capacitor',
      'isolated sphere',
      'force between plates',
      'capacitance formula',
    ],
    'Dielectrics (Battery Connected vs Disconnected)': [
      'dielectric',
      'dielectrics',
      'dielectric slab',
      'conducting slab',
      'battery connected',
      'battery disconnected',
      'polarization',
      'breakdown',
      'induced charge',
      'force on dielectric',
    ],
    'Capacitor Networks & Energy Loss': [
      'capacitor network',
      'capacitor combination',
      'series parallel capacitor',
      'equivalent capacitance',
      'energy stored',
      'energy density',
      'heat loss',
      'energy loss',
      'wheatstone capacitor',
      'switch closing',
      'nodal analysis capacitor',
    ],
  },
  'current-electricity': {
    'Drift Velocity, Mobility & Temperature Dependence': [
      'drift velocity',
      'mobility',
      'relaxation time',
      'ohm law',
      'current density',
      'resistivity',
      'conductivity',
      'temperature coefficient',
      'stretching of wire',
      'color code',
      'thermistor',
    ],
    'Resistor Networks, Symmetry & Kirchhoff Laws': [
      'resistor',
      'resistors',
      'resistance network',
      'series parallel',
      'equivalent resistance',
      'symmetry',
      'infinite ladder',
      'cube resistance',
      'kirchhoff',
      'kvl',
      'kcl',
      'nodal analysis',
      'joule heating',
      'electrical power',
      'bulb',
      'fuse',
    ],
    'Cells, Internal Resistance & Maximum Power': [
      'cell',
      'cells',
      'emf',
      'internal resistance',
      'terminal voltage',
      'terminal potential',
      'grouping of cells',
      'mixed grouping',
      'maximum power transfer',
      'battery',
    ],
    'Wheatstone Bridge, Meter Bridge & Potentiometer': [
      'wheatstone',
      'wheatstone bridge',
      'meter bridge',
      'potentiometer',
      'null point',
      'balance point',
      'potential gradient',
      'post office box',
      'carey foster',
    ],
    'Ammeter, Voltmeter & RC Charging/Discharging': [
      'ammeter',
      'voltmeter',
      'shunt',
      'galvanometer',
      'rc circuit',
      'charging',
      'discharging',
      'time constant',
      'steady state capacitor',
    ],
  },
  'moving-charges-magnetism': {
    'Biot-Savart Law (Straight Wire, Arc & Loop)': [
      'biot savart',
      'biot-savart',
      'straight wire',
      'finite wire',
      'circular loop',
      'circular arc',
      'magnetic field due to current',
      'helmholtz',
      'moving charge field',
    ],
    'Ampere Circuital Law, Solenoid & Toroid': [
      'ampere',
      'ampere law',
      'ampere circuital',
      'solenoid',
      'toroid',
      'thick wire',
      'hollow cylinder',
      'infinite sheet',
      'coaxial cable',
      'cavity magnetic field',
    ],
    'Lorentz Force, Helical Path & Velocity Selector': [
      'lorentz',
      'lorentz force',
      'magnetic force on charge',
      'circular path',
      'helical path',
      'pitch',
      'velocity selector',
      'cyclotron',
      'crossed fields',
      'hall effect',
    ],
    'Force Between Parallel Currents & Torque on Loop': [
      'parallel wires',
      'parallel currents',
      'force on current carrying wire',
      'current carrying conductor',
      'torque on loop',
      'magnetic dipole moment',
      'revolving electron',
      'gyromagnetic',
      'bohr magneton',
    ],
    'Moving Coil Galvanometer Conversion': [
      'moving coil galvanometer',
      'galvanometer',
      'current sensitivity',
      'voltage sensitivity',
      'radial magnetic field',
      'conversion to ammeter',
      'conversion to voltmeter',
    ],
  },
  'magnetism-matter': {
    'Bar Magnet Field, Potential Energy & Oscillation': [
      'bar magnet',
      'magnetic dipole',
      'pole strength',
      'cutting magnet',
      'vibration magnetometer',
      'deflection magnetometer',
      'tangent galvanometer',
      'earth magnetism',
      'angle of dip',
      'declination',
      'magnetic meridian',
      'neutral point',
    ],
    'Magnetic Susceptibility, Permeability & Intensity': [
      'susceptibility',
      'permeability',
      'relative permeability',
      'magnetization',
      'magnetizing field',
      'magnetic intensity',
      'bohr magneton',
      'gauss law in magnetism',
    ],
    'Diamagnetic, Paramagnetic & Ferromagnetic Materials': [
      'diamagnetic',
      'paramagnetic',
      'ferromagnetic',
      'magnetic materials',
      'magnetic properties',
      'meissner',
      'domain',
    ],
    'Curie Law & Hysteresis Loop': [
      'curie',
      'curie law',
      'curie temperature',
      'curie weiss',
      'hysteresis',
      'retentivity',
      'coercivity',
      'soft iron',
      'permanent magnet',
      'electromagnet',
    ],
  },
  'electromagnetic-induction': {
    'Faraday Law & Lenz Law Polarity': [
      'faraday',
      'faraday law',
      'lenz',
      'lenz law',
      'magnetic flux',
      'induced emf',
      'induced current',
      'induced charge',
      'flux change',
      'coil flip',
    ],
    'Motional EMF in Sliding & Rotating Rods': [
      'motional emf',
      'sliding rod',
      'moving rod',
      'rotating rod',
      'rotating disc',
      'faraday disc',
      'rail',
      'terminal velocity rod',
      'aeroplane wing',
      'ac generator',
    ],
    'Induced Electric Field & Eddy Currents': [
      'induced electric field',
      'non conservative electric field',
      'time varying magnetic field',
      'betatron',
      'eddy current',
      'eddy currents',
      'magnetic braking',
    ],
    'Self-Inductance, Mutual Inductance & LR Growth/Decay': [
      'self inductance',
      'self induction',
      'mutual inductance',
      'mutual induction',
      'inductor',
      'energy in inductor',
      'magnetic energy density',
      'lr circuit',
      'rl circuit',
      'growth and decay',
      'time constant',
      'lc oscillation',
      'choke coil',
      'combination of inductors',
    ],
  },
  'alternating-current': {
    'RMS/Average Values & Phasor Diagrams': [
      'rms',
      'average value',
      'mean value',
      'peak value',
      'form factor',
      'phasor',
      'phase difference',
      'hot wire ammeter',
      'sinusoidal ac',
      'half cycle average',
    ],
    'Pure R, L, C & Series LCR Impedance': [
      'pure resistor',
      'pure inductor',
      'pure capacitor',
      'reactance',
      'inductive reactance',
      'capacitive reactance',
      'impedance',
      'lcr',
      'series lcr',
      'lr ac',
      'rc ac',
      'rlc',
    ],
    'Resonance, Quality Factor & Bandwidth': [
      'resonance',
      'resonant frequency',
      'quality factor',
      'q factor',
      'sharpness',
      'bandwidth',
      'half power frequency',
      'tuning',
      'lc oscillations',
    ],
    'Power Factor, Wattless Current & Transformers': [
      'power factor',
      'ac power',
      'average power',
      'wattless current',
      'choke',
      'transformer',
      'step up',
      'step down',
      'turns ratio',
      'transformer efficiency',
      'transmission loss',
    ],
  },
  'electromagnetic-waves': {
    'Displacement Current & Maxwell Equations': [
      'displacement current',
      'maxwell',
      'maxwell equations',
      'ampere maxwell',
      'charging capacitor field',
    ],
    'Transverse E-B Relations & Poynting Vector': [
      'transverse',
      'e and b',
      'speed of em wave',
      'refractive index em',
      'poynting',
      'poynting vector',
      'wave equation em',
      'direction of propagation',
    ],
    'Radiation Pressure & Energy Density': [
      'radiation pressure',
      'energy density',
      'intensity',
      'momentum transfer',
      'absorbing surface',
      'reflecting surface',
      'em energy',
    ],
    'Electromagnetic Spectrum & Wavelength Ranges': [
      'spectrum',
      'em spectrum',
      'radio',
      'microwave',
      'infrared',
      'visible',
      'ultraviolet',
      'x-ray',
      'gamma ray',
      'wavelength range',
      'frequency range',
      'uses of em waves',
    ],
  },
  'ray-optics': {
    'Spherical Mirrors & Lateral/Longitudinal Magnification': [
      'mirror',
      'plane mirror',
      'spherical mirror',
      'concave mirror',
      'convex mirror',
      'reflection',
      'mirror formula',
      'magnification',
      'velocity of image',
      'number of images',
      'field of view',
      'deviation by mirror',
    ],
    'Refraction, Apparent Depth & Total Internal Reflection': [
      'refraction',
      'snell',
      'snell law',
      'refractive index',
      'apparent depth',
      'glass slab',
      'lateral shift',
      'normal shift',
      'total internal reflection',
      'tir',
      'critical angle',
      'optical fiber',
      'optical fibre',
      'spherical refracting surface',
      'mirage',
    ],
    'Prism Deviation, Minimum Deviation & Dispersion': [
      'prism',
      'minimum deviation',
      'angle of deviation',
      'grazing emergence',
      'thin prism',
      'dispersion',
      'dispersive power',
      'chromatic aberration',
      'achromatic',
      'rainbow',
      'scattering',
    ],
    'Lens Maker Formula, Lens Combinations & Silvered Lens': [
      'lens',
      'convex lens',
      'concave lens',
      'thin lens',
      'lens formula',
      'lens maker',
      'power of lens',
      'dioptre',
      'combination of lenses',
      'equivalent focal length',
      'silvered lens',
      'cutting of lens',
      'displacement method',
      'bessel method',
      'newton lens formula',
    ],
    'Microscopes & Astronomical Telescopes': [
      'optical instrument',
      'optical instruments',
      'microscope',
      'simple microscope',
      'compound microscope',
      'telescope',
      'astronomical telescope',
      'reflecting telescope',
      'magnifying power',
      'tube length',
      'human eye',
      'myopia',
      'hypermetropia',
      'resolving power',
    ],
  },
  'wave-optics': {
    'Huygens Principle & Coherent Superposition': [
      'huygens',
      'wavefront',
      'coherent',
      'coherence',
      'superposition',
      'interference intensity',
      'resultant intensity',
      'constructive',
      'destructive',
      'phase difference',
      'path difference',
      'doppler effect in light',
    ],
    'Young Double Slit Experiment (YDSE) & Thin Slab Shift': [
      'ydse',
      'young double slit',
      'double slit',
      'fringe width',
      'fringe shift',
      'thin slab',
      'glass plate',
      'white light fringes',
      'immersed ydse',
      'thin film interference',
      'newton rings',
      'fresnel biprism',
      'lloyd mirror',
    ],
    'Single-Slit Fraunhofer Diffraction': [
      'diffraction',
      'single slit',
      'fraunhofer',
      'central maximum',
      'angular width',
      'fresnel distance',
      'resolving power',
      'rayleigh criterion',
      'limit of resolution',
    ],
    'Polarization, Malus Law & Brewster Angle': [
      'polarization',
      'polaroid',
      'malus',
      'malus law',
      'brewster',
      'brewster angle',
      'polarizing angle',
      'unpolarized',
      'crossed polaroids',
      'analyzer',
      'nicol prism',
    ],
  },
  'dual-nature': {
    'Photoelectric Effect & Einstein Equation': [
      'photoelectric',
      'einstein equation',
      'work function',
      'threshold frequency',
      'threshold wavelength',
      'photoelectron',
      'maximum kinetic energy',
      'lenard',
      'hallwachs',
    ],
    'Stopping Potential, Photocurrent & Intensity Graphs': [
      'stopping potential',
      'cut off potential',
      'photocurrent',
      'saturation current',
      'intensity graph',
      'frequency graph',
      'retarding potential',
    ],
    'Photon Momentum & Radiation Force': [
      'photon',
      'photon energy',
      'photon flux',
      'number of photons',
      'photon momentum',
      'radiation force',
      'radiation pressure',
      'compton',
    ],
    'de Broglie Wavelength of Particles & Accelerated Charges': [
      'de broglie',
      'matter wave',
      'matter waves',
      'electron wavelength',
      'accelerated charge',
      'thermal neutron',
      'davisson germer',
      'electron microscope',
      'heisenberg',
    ],
  },
  atoms: {
    'Rutherford Scattering & Distance of Closest Approach': [
      'rutherford',
      'alpha scattering',
      'gold foil',
      'distance of closest approach',
      'closest approach',
      'impact parameter',
      'thomson model',
    ],
    'Bohr Model Radii, Velocity & Energy Levels': [
      'bohr',
      'bohr model',
      'bohr radius',
      'orbital velocity',
      'energy level',
      'energy levels',
      'ionization energy',
      'hydrogen like',
      'angular momentum quantization',
      'orbital frequency',
      'magnetic moment in bohr',
      'reduced mass atom',
    ],
    'Hydrogen Spectral Series (Lyman, Balmer, Paschen)': [
      'spectral series',
      'hydrogen spectrum',
      'emission spectrum',
      'absorption spectrum',
      'lyman',
      'balmer',
      'paschen',
      'brackett',
      'pfund',
      'rydberg',
      'number of spectral lines',
      'series limit',
    ],
    'Atomic Excitation, Recoil & X-Ray Cutoff Wavelength': [
      'excitation',
      'excitation potential',
      'atomic collision',
      'franck hertz',
      'recoil',
      'x-ray',
      'x ray',
      'cutoff wavelength',
      'continuous x-ray',
      'characteristic x-ray',
      'moseley law',
      'k alpha',
      'k beta',
      'coolidge tube',
    ],
  },
  nuclei: {
    'Nuclear Radius, Density & Mass Defect': [
      'nuclear radius',
      'nuclear size',
      'nuclear density',
      'mass defect',
      'isotopes',
      'isobars',
      'isotones',
      'atomic mass unit',
      'amu',
      'nuclear force',
      'packing fraction',
    ],
    'Binding Energy per Nucleon & Stability': [
      'binding energy',
      'binding energy per nucleon',
      'stability',
      'be curve',
      'mass energy equivalence',
      'separation energy',
    ],
    'Q-Value of Nuclear Fission & Fusion Reactions': [
      'q value',
      'q-value',
      'fission',
      'fusion',
      'nuclear reaction',
      'nuclear reactor',
      'chain reaction',
      'moderator',
      'threshold energy',
      'recoil energy',
      'proton proton cycle',
    ],
    'Radioactive Decay Law, Half-Life & Activity': [
      'radioactive',
      'radioactivity',
      'decay law',
      'decay constant',
      'half life',
      'half-life',
      'mean life',
      'activity',
      'becquerel',
      'curie',
      'alpha decay',
      'beta decay',
      'gamma decay',
      'parallel decay',
      'successive decay',
      'carbon dating',
    ],
  },
  semiconductors: {
    'Intrinsic/Extrinsic Bands & Carrier Concentration': [
      'energy band',
      'band gap',
      'forbidden gap',
      'intrinsic',
      'extrinsic',
      'n-type',
      'p-type',
      'doping',
      'donor',
      'acceptor',
      'carrier concentration',
      'mass action law',
      'holes and electrons',
      'conductivity semiconductor',
    ],
    'p-n Junction Diode Forward/Reverse Bias & Rectifiers': [
      'p-n junction',
      'pn junction',
      'depletion layer',
      'barrier potential',
      'forward bias',
      'reverse bias',
      'diode circuit',
      'ideal diode',
      'rectifier',
      'half wave',
      'full wave',
      'ripple',
      'filter',
      'dynamic resistance',
    ],
    'Zener Diode Voltage Regulator, LED & Photodiode': [
      'zener',
      'zener diode',
      'voltage regulator',
      'breakdown voltage',
      'led',
      'light emitting diode',
      'photodiode',
      'solar cell',
      'transistor',
      'bjt',
      'amplifier',
      'common emitter',
    ],
    'Boolean Algebra & Logic Gates (AND, OR, NOT, NAND, NOR, XOR)': [
      'logic gate',
      'logic gates',
      'boolean',
      'truth table',
      'de morgan',
      'nand',
      'nor',
      'xor',
      'xnor',
      'universal gate',
      'digital electronics',
      'waveform',
    ],
  },
  'experimental-physics': {
    'Spherometer, Travelling Microscope & Parallax': [
      'spherometer',
      'travelling microscope',
      'traveling microscope',
      'parallax',
      'index error',
      'optical bench',
      'focal length experiment',
      'prism spectrometer',
      'uv method',
    ],
    'Surface Tension, Young Modulus & Resonance Column Labs': [
      'capillary lab',
      'searle apparatus',
      'young modulus experiment',
      'resonance column experiment',
      'viscosity experiment',
      'cooling curve',
      'pendulum lab',
      'sonometer lab',
      'specific heat lab',
    ],
    'Metre Bridge, Post-Office Box & Diode Characteristic Graphs': [
      'meter bridge experiment',
      'post office box',
      'half deflection',
      'figure of merit',
      'galvanometer resistance',
      'diode characteristic',
      'zener characteristic',
      'potentiometer lab',
      'multimeter',
    ],
    'Error Propagation in Experimental Readings': [
      'error propagation',
      'experimental reading',
      'least count error',
      'random error',
      'systematic error',
      'instrumental error',
      'percentage error lab',
    ],
  },
};

const STOP_WORDS = new Set([
  'a',
  'an',
  'the',
  'and',
  'or',
  'of',
  'in',
  'on',
  'at',
  'to',
  'for',
  'by',
  'with',
  'from',
  'into',
  'about',
  'as',
  'vs',
  'its',
  'is',
  'are',
  'due',
  'under',
  'between',
  'law',
  'laws',
  'principle',
  'theorem',
  'formula',
  'equation',
  'equations',
  'concept',
  'concepts',
  'basic',
  'basics',
  'introduction',
  'application',
  'applications',
  'problem',
  'problems',
  'question',
  'questions',
  'based',
  'numerical',
  'numericals',
  'type',
  'section',
  'topic',
  'subtopic',
  'part',
  'unit',
  'chapter',
  'physics',
]);

const GENERIC_LABELS = new Set([
  'general',
  'misc',
  'miscellaneous',
  'mixed',
  'mixed concepts',
  'mixed problem',
  'mixed problems',
  'mixed questions',
  'other',
  'others',
  'all',
  'all topics',
  'all subtopics',
  'uncategorized',
  'none',
  'na',
  'n a',
  'pyq',
  'pyqs',
  'previous year',
  'previous years',
  'exercise',
  'practice',
  'assignment',
  'dpp',
  'archive',
  'ncert',
  'objective',
  'subjective',
  'conceptual',
  'numerical',
  'numericals',
  'integer',
  'mcq',
  'single correct',
  'multiple correct',
  'level 1',
  'level 2',
  'level 3',
  'jee main',
  'jee advanced',
  'neet',
]);

const SPELLING_REPLACEMENTS: ReadonlyArray<[RegExp, string]> = [
  [/\bcentres?\b/g, 'center'],
  [/\bmetres?\b/g, 'meter'],
  [/\bcallipers?\b/g, 'caliper'],
  [/\bcalipers?\b/g, 'caliper'],
  [/\bpolarisations?\b/g, 'polarization'],
  [/\bpolarised\b/g, 'polarized'],
  [/\bpolarising\b/g, 'polarizing'],
  [/\bunpolarised\b/g, 'unpolarized'],
  [/\banalyser\b/g, 'analyzer'],
  [/\bvapours?\b/g, 'vapor'],
  [/\bcolours?\b/g, 'color'],
  [/\bbehaviours?\b/g, 'behavior'],
  [/\bfibres?\b/g, 'fiber'],
  [/\bcalorimetery\b/g, 'calorimetry'],
  [/\bhysterisis\b/g, 'hysteresis'],
  [/\bphotoelectirc\b/g, 'photoelectric'],
  [/\bcapillaries\b/g, 'capillarity'],
  [/\bcapillary\b/g, 'capillarity'],
  [/\btravelling\b/g, 'traveling'],
  [/\bionisation\b/g, 'ionization'],
  [/\bquantisation\b/g, 'quantization'],
  [/\bmagnetisation\b/g, 'magnetization'],
  [/\bdioptres?\b/g, 'diopter'],
  [/\bdisks?\b/g, 'disc'],
  [/\bdiscs?\b/g, 'disc'],
];

/**
 * Strips leading coaching/book section numbering like "Section 2:", "Topic 3 -", "Part A.", "[1]", "(ii)".
 */
export function stripSectionPrefix(raw: string): string {
  return raw
    .trim()
    .replace(
      /^(?:(?:section|sec|topic|subtopic|sub-topic|part|unit|exercise|ex|level|type|set|module|ch|chapter)\s*[a-z0-9ivx]+\s*[:.\-–—)\]]\s*)+/i,
      '',
    )
    .replace(/^(?:\(?[0-9a-z]{1,3}\)|\[[0-9a-z]{1,3}\]|[0-9]{1,2}\.)\s+/i, '')
    .trim();
}

export function normalizeSubtopicText(raw: string): string {
  let s = stripSectionPrefix(raw)
    .toLowerCase()
    .replace(/['’]s\b/g, '')
    .replace(/&/g, ' and ')
    .replace(/p[\s-]*n\s+junction/g, 'pn junction')
    .replace(/p[\s-]*v\b/g, 'pv')
    .replace(/v[\s-]*t\b/g, 'vt')
    .replace(/x[\s-]*t\b/g, 'xt')
    .replace(/a[\s-]*t\b/g, 'at')
    .replace(/u[\s-]*x\b/g, 'ux')
    .replace(/f[\s-]*x\b/g, 'fx')
    .replace(/e[\s-]*b\b/g, 'eb')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  for (const [pattern, replacement] of SPELLING_REPLACEMENTS) {
    s = s.replace(pattern, replacement);
  }
  return s.replace(/\s+/g, ' ').trim();
}

function stemToken(token: string): string {
  if (token.length <= 3) return token;
  if (token.endsWith('ies') && token.length > 4) {
    return `${token.slice(0, -3)}y`;
  }
  if (token.endsWith('ses') || token.endsWith('xes') || token.endsWith('ches') || token.endsWith('shes')) {
    return token.slice(0, -2);
  }
  if (token.endsWith('s') && !token.endsWith('ss') && !token.endsWith('us') && !token.endsWith('is')) {
    return token.slice(0, -1);
  }
  return token;
}

function extractTokens(normalized: string): string[] {
  if (!normalized) return [];
  return normalized
    .split(' ')
    .map((t) => stemToken(t))
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
}

function tokenDice(a: string[], b: string[]): number {
  if (a.length === 0 || b.length === 0) return 0;
  const setA = new Set(a);
  const setB = new Set(b);
  let shared = 0;
  for (const t of setA) {
    if (setB.has(t)) shared += 1;
  }
  return (2 * shared) / (setA.size + setB.size);
}

function charTrigrams(text: string): Set<string> {
  const compact = text.replace(/\s+/g, ' ').trim();
  const grams = new Set<string>();
  if (compact.length < 3) {
    if (compact) grams.add(compact);
    return grams;
  }
  for (let i = 0; i <= compact.length - 3; i += 1) {
    grams.add(compact.slice(i, i + 3));
  }
  return grams;
}

function trigramJaccard(a: string, b: string): number {
  const ga = charTrigrams(a);
  const gb = charTrigrams(b);
  if (ga.size === 0 || gb.size === 0) return 0;
  let inter = 0;
  for (const g of ga) {
    if (gb.has(g)) inter += 1;
  }
  return inter / (ga.size + gb.size - inter);
}

function containsWholePhrase(haystack: string, phrase: string): boolean {
  if (!haystack || !phrase) return false;
  if (haystack === phrase) return true;
  const paddedHay = ` ${haystack} `;
  const paddedNeedle = ` ${phrase} `;
  return paddedHay.includes(paddedNeedle);
}

export function isPresetSubtopic(chapterId: string, subtopic?: string): boolean {
  if (!subtopic) return false;
  const chapter = CHAPTER_BY_ID[chapterId];
  return Boolean(chapter && chapter.subtopics.includes(subtopic));
}

export function isGenericSubtopicLabel(rawSubtopic?: string, chapterId?: string): boolean {
  if (!rawSubtopic || !rawSubtopic.trim()) return true;
  const cleaned = normalizeSubtopicText(rawSubtopic);
  if (!cleaned || cleaned.length <= 2) return true;
  if (GENERIC_LABELS.has(cleaned)) return true;
  if (/^(?:section|part|topic|set|exercise|level|module|unit)\s*[a-z0-9ivx]+$/.test(cleaned)) {
    return true;
  }
  if (chapterId && CHAPTER_BY_ID[chapterId]) {
    const ch = CHAPTER_BY_ID[chapterId];
    const normTitle = normalizeSubtopicText(ch.title);
    const normShort = normalizeSubtopicText(ch.shortTitle);
    const normId = normalizeSubtopicText(ch.id.replace(/-/g, ' '));
    if (cleaned === normTitle || cleaned === normShort || cleaned === normId) {
      return true;
    }
  }
  return false;
}

interface PresetIndexEntry {
  preset: string;
  normPreset: string;
  tokens: string[];
  aliases: Array<{ norm: string; tokens: string[]; isMultiWord: boolean }>;
}

const CHAPTER_PRESET_INDEX: Record<string, PresetIndexEntry[]> = {};

function getChapterPresetIndex(chapterId: string): PresetIndexEntry[] {
  if (CHAPTER_PRESET_INDEX[chapterId]) {
    return CHAPTER_PRESET_INDEX[chapterId];
  }
  const chapter = CHAPTER_BY_ID[chapterId];
  if (!chapter) return [];

  const aliasMap = SUBTOPIC_ALIASES[chapterId] ?? {};
  const entries: PresetIndexEntry[] = chapter.subtopics.map((preset) => {
    const normPreset = normalizeSubtopicText(preset);
    const tokens = extractTokens(normPreset);
    const rawAliases = aliasMap[preset] ?? [];
    const seen = new Set<string>();
    const aliases: Array<{ norm: string; tokens: string[]; isMultiWord: boolean }> = [];
    for (const rawAlias of rawAliases) {
      const norm = normalizeSubtopicText(rawAlias);
      if (!norm || seen.has(norm)) continue;
      seen.add(norm);
      aliases.push({
        norm,
        tokens: extractTokens(norm),
        isMultiWord: norm.includes(' '),
      });
    }
    return { preset, normPreset, tokens, aliases };
  });

  CHAPTER_PRESET_INDEX[chapterId] = entries;
  return entries;
}

export interface SubtopicScoreBreakdown {
  subtopic: string;
  labelScore: number;
  stemScore: number;
  totalScore: number;
  exactLabelMatch: boolean;
}

function scoreLabelAgainstPreset(normLabel: string, labelTokens: string[], entry: PresetIndexEntry): number {
  if (!normLabel) return 0;
  if (normLabel === entry.normPreset) return 100;

  let score = 0;

  // 1. Substring containment against canonical preset title
  if (normLabel.length >= 5 && entry.normPreset.includes(normLabel)) {
    score += 5;
  } else if (entry.normPreset.length >= 5 && normLabel.includes(entry.normPreset)) {
    score += 5;
  }

  // 2. Curated physics aliases
  let aliasHits = 0;
  for (const alias of entry.aliases) {
    if (containsWholePhrase(normLabel, alias.norm)) {
      score += alias.isMultiWord ? 7 : 4.5;
      aliasHits += 1;
    } else if (alias.norm.length >= 5 && normLabel.includes(alias.norm)) {
      score += 3.5;
      aliasHits += 1;
    } else if (alias.tokens.length >= 2) {
      const dice = tokenDice(labelTokens, alias.tokens);
      if (dice >= 0.75) {
        score += 4.5 * dice;
        aliasHits += 1;
      }
    }
    if (aliasHits >= 3) break;
  }

  // 3. Stemmed token Dice similarity against canonical preset title
  const dice = tokenDice(labelTokens, entry.tokens);
  score += dice * 8;

  // 4. Character trigram similarity (catches typos & morphological forms)
  const tri = trigramJaccard(normLabel, entry.normPreset);
  if (tri >= 0.18) {
    score += tri * 3.5;
  }

  // Best trigram similarity against any alias (catches typos like "Hysterisis", "Photoelectirc")
  let bestAliasTri = 0;
  for (const alias of entry.aliases) {
    if (alias.norm.length < 5) continue;
    const t = trigramJaccard(normLabel, alias.norm);
    if (t > bestAliasTri) bestAliasTri = t;
  }
  if (bestAliasTri >= 0.45) {
    score += bestAliasTri * 4;
  }

  return score;
}

function scoreStemAgainstPreset(normStem: string, stemTokens: Set<string>, entry: PresetIndexEntry): number {
  if (!normStem) return 0;
  let score = 0;

  for (const alias of entry.aliases) {
    if (containsWholePhrase(normStem, alias.norm)) {
      score += alias.isMultiWord ? 3.2 : 2;
    } else if (alias.norm.length >= 6 && normStem.includes(alias.norm)) {
      score += 1.6;
    }
  }

  let tokenMatches = 0;
  for (const tok of entry.tokens) {
    if (tok.length >= 3 && stemTokens.has(tok)) {
      tokenMatches += 1;
    }
  }
  score += Math.min(tokenMatches, 4) * 1.25;

  return score;
}

export function scoreSubtopicsForChapter(
  chapterId: string,
  rawSubtopic?: string,
  stemMarkdown?: string,
): SubtopicScoreBreakdown[] {
  const entries = getChapterPresetIndex(chapterId);
  if (entries.length === 0) return [];

  const generic = isGenericSubtopicLabel(rawSubtopic, chapterId);
  const normLabel = !generic && rawSubtopic ? normalizeSubtopicText(rawSubtopic) : '';
  const labelTokens = extractTokens(normLabel);

  const cleanStem = stemMarkdown
    ? normalizeSubtopicText(
        stemMarkdown
          .replace(/\\[a-z]+/gi, ' ')
          .replace(/\$\$?/g, ' '),
      )
    : '';
  const stemTokens = new Set(extractTokens(cleanStem));

  return entries
    .map((entry) => {
      const exactLabelMatch = Boolean(normLabel && normLabel === entry.normPreset);
      const labelScore = exactLabelMatch
        ? 100
        : scoreLabelAgainstPreset(normLabel, labelTokens, entry);
      const stemScore = scoreStemAgainstPreset(cleanStem, stemTokens, entry);

      // Subtopic label leads when meaningful; stem breaks ties or leads when label is generic/unmatched.
      const totalScore = exactLabelMatch
        ? 100 + stemScore * 0.01
        : labelScore >= 2.2
          ? labelScore * 2.5 + stemScore * 0.45
          : labelScore * 1.5 + stemScore;

      return {
        subtopic: entry.preset,
        labelScore,
        stemScore,
        totalScore,
        exactLabelMatch,
      };
    })
    .sort((a, b) => b.totalScore - a.totalScore);
}

export interface SubtopicMatchResult {
  subtopic: string;
  confidence: 'exact' | 'high' | 'medium' | 'fallback';
  changed: boolean;
  originalSubtopic?: string;
}

/**
 * Deterministically maps a single question's raw subtopic label (and optional stem)
 * onto one of the canonical preset subtopics of `chapterId`.
 */
export function matchSubtopic(
  chapterId: string,
  rawSubtopic?: string,
  stemMarkdown?: string,
): SubtopicMatchResult {
  const chapter = CHAPTER_BY_ID[chapterId];
  if (!chapter || chapter.subtopics.length === 0) {
    const fallback = rawSubtopic?.trim() || '';
    return { subtopic: fallback, confidence: 'fallback', changed: false };
  }

  const trimmedRaw = rawSubtopic?.trim();
  if (trimmedRaw && chapter.subtopics.includes(trimmedRaw)) {
    return { subtopic: trimmedRaw, confidence: 'exact', changed: false };
  }

  const ranked = scoreSubtopicsForChapter(chapterId, trimmedRaw, stemMarkdown);
  const top = ranked[0];
  const winner = top ? top.subtopic : chapter.subtopics[0];

  let confidence: SubtopicMatchResult['confidence'] = 'fallback';
  if (top?.exactLabelMatch) {
    confidence = 'exact';
  } else if (top && top.totalScore >= 8) {
    confidence = 'high';
  } else if (top && top.totalScore >= 2) {
    confidence = 'medium';
  }

  const generic = isGenericSubtopicLabel(trimmedRaw, chapterId);
  const changed = trimmedRaw !== winner;
  return {
    subtopic: winner,
    confidence,
    changed,
    originalSubtopic:
      trimmedRaw && !generic && trimmedRaw !== winner ? trimmedRaw : undefined,
  };
}

export interface SubtopicMappingSummary {
  chapterId: string;
  targetSubtopic: string;
  rawSubtopics: string[];
  count: number;
}

export interface BatchSubtopicResult {
  questions: PhysicsQuestion[];
  mappings: SubtopicMappingSummary[];
  recategorizedCount: number;
}

function areLabelsSimilar(normA: string, tokA: string[], normB: string, tokB: string[]): boolean {
  if (normA === normB) return true;
  if (normA.length >= 6 && normB.length >= 6 && (normA.includes(normB) || normB.includes(normA))) {
    return true;
  }
  const dice = tokenDice(tokA, tokB);
  if (dice >= 0.65 && tokA.length > 0 && tokB.length > 0) return true;
  if (trigramJaccard(normA, normB) >= 0.72) return true;
  return false;
}

interface LabelCluster {
  members: Array<{
    qIndex: number;
    rawLabel: string;
    normLabel: string;
    tokens: string[];
  }>;
}

/**
 * Batch / section-aware auto-categorizer:
 * 1. Groups imported questions by chapterId.
 * 2. Clusters similarly named imported section/subtopic labels within each chapter.
 * 3. Pools label + stem evidence across all questions in each cluster to pick one consistent
 *    canonical preset subtopic (allowing single-question overrides only for decisive stem outliers).
 * 4. Classifies missing/generic section labels individually from their question stems.
 */
export function autocategorizeImportedSubtopics(
  questions: PhysicsQuestion[],
  options: { preserveExistingExact?: boolean } = {},
): BatchSubtopicResult {
  const preserveExistingExact = options.preserveExistingExact ?? true;
  const output: PhysicsQuestion[] = questions.map((q) => ({ ...q }));

  // Group question indices by chapterId
  const byChapter = new Map<string, number[]>();
  output.forEach((q, idx) => {
    if (!CHAPTER_BY_ID[q.chapterId]) return;
    const list = byChapter.get(q.chapterId) ?? [];
    list.push(idx);
    byChapter.set(q.chapterId, list);
  });

  // Track mapping summaries: `${chapterId}::${targetSubtopic}` -> { rawSet, count }
  const mappingMap = new Map<
    string,
    { chapterId: string; targetSubtopic: string; rawSet: Set<string>; count: number }
  >();
  let recategorizedCount = 0;

  const recordMapping = (chapterId: string, rawLabel: string | undefined, targetSubtopic: string) => {
    const trimmed = rawLabel?.trim();
    if (!trimmed || trimmed === targetSubtopic) return;
    if (isGenericSubtopicLabel(trimmed, chapterId)) return;
    const key = `${chapterId}::${targetSubtopic}`;
    const existing = mappingMap.get(key) ?? {
      chapterId,
      targetSubtopic,
      rawSet: new Set<string>(),
      count: 0,
    };
    existing.rawSet.add(trimmed);
    existing.count += 1;
    mappingMap.set(key, existing);
  };

  for (const [chapterId, indices] of byChapter.entries()) {
    const chapter = CHAPTER_BY_ID[chapterId];
    if (!chapter || chapter.subtopics.length === 0) continue;

    const clusters: LabelCluster[] = [];
    const genericIndices: number[] = [];

    for (const qIndex of indices) {
      const q = output[qIndex];
      const hasExactPreset = isPresetSubtopic(chapterId, q.subtopic);
      if (preserveExistingExact && hasExactPreset) {
        continue;
      }

      const rawLabel = (q.originalSubtopic || q.subtopic || '').trim();
      if (hasExactPreset && !q.originalSubtopic) {
        continue;
      }

      if (!rawLabel || isGenericSubtopicLabel(rawLabel, chapterId)) {
        genericIndices.push(qIndex);
        continue;
      }

      const normLabel = normalizeSubtopicText(rawLabel);
      const tokens = extractTokens(normLabel);

      // Attach to first similar label cluster in this chapter
      let placed = false;
      for (const cluster of clusters) {
        if (
          cluster.members.some((m) =>
            areLabelsSimilar(m.normLabel, m.tokens, normLabel, tokens),
          )
        ) {
          cluster.members.push({ qIndex, rawLabel, normLabel, tokens });
          placed = true;
          break;
        }
      }
      if (!placed) {
        clusters.push({ members: [{ qIndex, rawLabel, normLabel, tokens }] });
      }
    }

    // Resolve each similarly-named section cluster using pooled label + aggregated stem consensus
    for (const cluster of clusters) {
      const pooledScores = new Map<
        string,
        { labelSum: number; stemSum: number; total: number }
      >();
      for (const preset of chapter.subtopics) {
        pooledScores.set(preset, { labelSum: 0, stemSum: 0, total: 0 });
      }

      const perMemberScores = new Map<number, SubtopicScoreBreakdown[]>();
      for (const member of cluster.members) {
        const q = output[member.qIndex];
        const scores = scoreSubtopicsForChapter(chapterId, member.rawLabel, q.stemMarkdown);
        perMemberScores.set(member.qIndex, scores);
        for (const s of scores) {
          const acc = pooledScores.get(s.subtopic);
          if (!acc) continue;
          acc.labelSum += s.labelScore;
          acc.stemSum += s.stemScore;
          acc.total += s.totalScore;
        }
      }

      const rankedCluster = Array.from(pooledScores.entries())
        .map(([subtopic, agg]) => ({
          subtopic,
          avgLabel: agg.labelSum / cluster.members.length,
          avgStem: agg.stemSum / cluster.members.length,
          total: agg.total,
        }))
        .sort((a, b) => b.total - a.total);

      const clusterWinner = rankedCluster[0]?.subtopic ?? chapter.subtopics[0];
      const clusterLabelDecisive = (rankedCluster[0]?.avgLabel ?? 0) >= 6;

      for (const member of cluster.members) {
        const q = output[member.qIndex];
        const memberRanked = perMemberScores.get(member.qIndex) ?? [];
        const topStem = [...memberRanked].sort((a, b) => b.stemScore - a.stemScore)[0];
        const clusterEntryForMember = memberRanked.find((s) => s.subtopic === clusterWinner);

        // Allow an individual outlier override only if the section label wasn't already decisive
        // AND this question's own stem strongly points elsewhere.
        let chosenSubtopic = clusterWinner;
        if (
          !clusterLabelDecisive &&
          topStem &&
          topStem.subtopic !== clusterWinner &&
          topStem.stemScore >= 5.5 &&
          topStem.stemScore >= (clusterEntryForMember?.stemScore ?? 0) * 2.2
        ) {
          chosenSubtopic = topStem.subtopic;
        }

        const prevSubtopic = q.subtopic;
        q.subtopic = chosenSubtopic;
        if (member.rawLabel !== chosenSubtopic) {
          q.originalSubtopic = member.rawLabel;
          recordMapping(chapterId, member.rawLabel, chosenSubtopic);
        } else {
          delete q.originalSubtopic;
        }
        if (prevSubtopic !== chosenSubtopic) {
          recategorizedCount += 1;
        }
      }
    }

    // Resolve generic/missing labels individually from each question stem
    for (const qIndex of genericIndices) {
      const q = output[qIndex];
      const rawLabel = (q.originalSubtopic || q.subtopic || '').trim();
      const matched = matchSubtopic(chapterId, undefined, q.stemMarkdown);
      const prevSubtopic = q.subtopic;
      q.subtopic = matched.subtopic;
      if (rawLabel && !isGenericSubtopicLabel(rawLabel, chapterId) && rawLabel !== matched.subtopic) {
        q.originalSubtopic = rawLabel;
      }
      if (prevSubtopic !== matched.subtopic) {
        recategorizedCount += 1;
      }
    }
  }

  const mappings: SubtopicMappingSummary[] = Array.from(mappingMap.values())
    .map((m) => ({
      chapterId: m.chapterId,
      targetSubtopic: m.targetSubtopic,
      rawSubtopics: Array.from(m.rawSet).sort(),
      count: m.count,
    }))
    .sort((a, b) => b.count - a.count);

  return { questions: output, mappings, recategorizedCount };
}

export interface BankNormalizationResult {
  allQuestions: PhysicsQuestion[];
  changedQuestions: PhysicsQuestion[];
  mappings: SubtopicMappingSummary[];
  recategorizedCount: number;
}

/**
 * Idempotent bank-wide normalizer for already-imported IndexedDB questions or restored backups.
 * Returns only the subset of questions that actually changed so repeated calls do zero DB writes.
 */
export function normalizeBankSubtopics(
  questions: PhysicsQuestion[],
  options: { includeOriginalSubtopicReeval?: boolean } = {},
): BankNormalizationResult {
  const includeReeval = options.includeOriginalSubtopicReeval ?? false;
  const needsWork = questions.some(
    (q) =>
      Boolean(CHAPTER_BY_ID[q.chapterId]) &&
      (!isPresetSubtopic(q.chapterId, q.subtopic) || (includeReeval && Boolean(q.originalSubtopic))),
  );

  if (!needsWork) {
    return {
      allQuestions: questions,
      changedQuestions: [],
      mappings: [],
      recategorizedCount: 0,
    };
  }

  const batch = autocategorizeImportedSubtopics(questions, {
    preserveExistingExact: !includeReeval,
  });

  const changedQuestions: PhysicsQuestion[] = [];
  batch.questions.forEach((next, idx) => {
    const prev = questions[idx];
    if (
      prev.subtopic !== next.subtopic ||
      prev.originalSubtopic !== next.originalSubtopic
    ) {
      changedQuestions.push(next);
    }
  });

  return {
    allQuestions: batch.questions,
    changedQuestions,
    mappings: batch.mappings,
    recategorizedCount: changedQuestions.length,
  };
}

/**
 * Builds a concise prompt reference block listing canonical preset subtopics
 * so Gemini selects directly from Phyzix's preset taxonomy whenever possible.
 */
export function buildPresetSubtopicsPromptBlock(chapterId?: string | null): string {
  if (chapterId && CHAPTER_BY_ID[chapterId]) {
    const ch = CHAPTER_BY_ID[chapterId];
    return `Allowed preset subtopics for ${ch.id} (${ch.title}): ${ch.subtopics.join(' | ')}`;
  }
  const lines = PHYSICS_CHAPTERS.map(
    (ch) => `- ${ch.id}: ${ch.subtopics.join(' | ')}`,
  );
  return [
    'Canonical preset subtopics by chapterId (pick the exact matching preset string for your chosen chapterId):',
    ...lines,
  ].join('\n');
}
