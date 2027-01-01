import * as T from '../vendor/three.module.min.js'

// The turned profiles are specified in board units, as [radius, height] pairs.
const plinth = [
  [0, 0],
  [0.35, 0],
  [0.38, 0.014],
  [0.391, 0.034],
  [0.391, 0.057],
  [0.38, 0.073],
  [0.361, 0.078],
  [0.361, 0.1],
  [0.38, 0.113],
  [0.38, 0.142],
  [0.37, 0.166],
  [0.34, 0.195],
  [0.302, 0.216],
  [0.275, 0.229],
  [0.257, 0.246],
  [0.258, 0.259],
  [0.275, 0.274],
  [0.275, 0.291],
  [0.257, 0.305],
]
const stem = [
  [0.239, 0.307],
  [0.219, 0.33],
  [0.185, 0.404],
  [0.15, 0.513],
  [0.132, 0.624],
  [0.126, 0.74],
  [0.132, 0.812],
  [0.15, 0.868],
  [0.184, 0.907],
  [0.242, 0.922],
  [0.254, 0.937],
  [0.25, 0.956],
  [0.23, 0.967],
  [0.197, 0.972],
  [0.197, 1],
  [0.258, 1.015],
  [0.268, 1.03],
  [0.266, 1.049],
  [0.245, 1.062],
  [0.165, 1.077],
]

const vertexShader = `
  uniform float rank, galaxy;
  varying vec3 vNormal, vPosition;
  varying float height; varying vec3 localPos;
  void main() {
    vec3 shape = position;
    // U.L.T.R.A has a hexagonal plinth. Keep the upper silhouettes intact.
    if (rank > 4.5 && position.y < .35 && length(position.xz) > .18) {
      float face = mod(atan(position.z,position.x),1.047198) - .523599;
      shape.xz *= mix(1.0, .94 / cos(face), 1.0-smoothstep(.22,.35,position.y));
    }
    if (galaxy > 0.) {
      float warp = .16*sin(6.*position.y+galaxy);
      shape.xz *= 1.+warp*smoothstep(.15,.55,position.y);
    }
    vec4 pos = modelMatrix * vec4(shape,1.);
    vPosition = pos.xyz;
    vNormal = normalize(mat3(modelMatrix) * normal);
    height = pos.y; localPos = position;
    gl_Position = projectionMatrix * viewMatrix * pos;
  }
`

// A large window, a cool softbox and a warm strip light give the stones
// their curved reflections. Work in display colours for this stylized shader.
function glaze(finish, stone, gold, cut = false) {
  return new T.ShaderMaterial({
    vertexShader,
    uniforms: finish,
    defines: { STONE: +stone, GOLD: +gold, MITRE: +cut },
    fragmentShader: `
    varying vec3 vNormal, vPosition;
    varying float height; varying vec3 localPos;
    uniform vec3 tint, trim;
    uniform float finish, rank, studioGlow, galaxy, starlight, storm, cosmic;
    float lobe(vec3 r, vec3 light, float size) {
      return pow(max(0.,dot(r,normalize(light))),size);
    }
    void main() {
      vec3 n = normalize(vNormal);
      vec3 eye = normalize(cameraPosition - vPosition);
      vec3 r = reflect(-eye,n);
      float edge = pow(clamp(1. - dot(eye,n),0.,1.),3.);
      float key = dot(n,normalize(vec3(-.72,1.,.34)));
      float fill = dot(n,normalize(vec3(.65,.45,-.58)));
      float sky = smoothstep(-.4,.8,r.y);
      float window = lobe(r,vec3(-.74,.81,.45),10.);
      float rim = lobe(r,vec3(-.65,.3,-1.),6.);
      float line = lobe(r,vec3(.99,.48,-.55),15.);
      float strip = pow(max(0., 1.-abs(r.x+.62)*1.3), 9.) * sky;
      vec3 cl;
      #if GOLD
        cl = mix(vec3(.29,.12,.038),vec3(1.,.71,.32),sky);
        cl += vec3(1.,.88,.6)*(.58*window + .66*rim + .8*line + strip + .28*edge);
        cl += vec3(.57,.4,.19) * (smoothstep(.72,.99,-r.y) + .6*max(0.,key));
      #elif STONE
        cl = mix(vec3(.38,.24,.21), vec3(1.,.938,.802), smoothstep(-.63,1.04,key));
        cl += vec3(.118,.119,.133)*max(0.,fill);
        cl += vec3(.26,.205,.135)*(1.-smoothstep(-1.,-.35,n.y));
        cl += vec3(.26,.19,.12)*rim + vec3(.23,.22,.21)*line;
        cl += vec3(.21,.21,.23)*window + vec3(.18,.17,.13)*edge;
        cl -= vec3(.069,.07,.07)*smoothstep(.4,.96,n.y);
      #else
        cl = vec3(.045,.033,.066) + max(key,0.)*vec3(.08,.067,.105);
        cl += sky*vec3(.062,.051,.07) + .07*smoothstep(.55,1.,-r.y);
        cl += vec3(.48,.41,.38)*window + vec3(.68,.47,.36)*rim;
        cl += vec3(.39,.34,.55)*line + vec3(.23,.21,.3)*strip;
        cl += vec3(.39,.31,.33)*edge;
      #endif
      // The original finish is left intact for the starter set. Each side
      // shares a palette across the meshes, including promoted pieces.
      if (finish > .5) {
        vec3 highlight = mix(trim, vec3(1.), .62);
        if (finish > 1.5 && finish < 2.5) {
          // Split the reflections into facets, keeping the outline smooth.
          vec3 facet = normalize(floor(n * 4. + .5));
          vec3 ray = reflect(-eye,facet);
          float plane = dot(facet,normalize(vec3(-.72,1.,.34)));
          float flash = fract(dot(floor(n*4.+.5), vec3(.271,.453,.627)));
          float shine = smoothstep(.73,1.,flash)*.48 + .72*lobe(ray,vec3(-.74,.81,.45),22.);
          #if STONE
            cl = tint * (.36 + .57*smoothstep(-.8,1.,plane) + flash*.20);
            cl += highlight * (.07 + shine + edge*.25);
          #else
            cl = tint * (.22 + .65*smoothstep(-.5,1.,plane) + flash*.24);
            cl += trim * (shine*.68 + edge*.45) + .09*sky;
          #endif
          cl += highlight * (.27*line + .27*rim);
        } else {
          float gloss = smoothstep(-.12,.12,r.y);
          float gleam = .44*window + .34*line + .36*rim + .21*strip + .22*edge;
          #if STONE
            cl = tint * (.27 + .32*gloss + .49*smoothstep(-.8,1.,key));
            cl += highlight * (.07 + gleam + .32*smoothstep(.57,.99,-r.y));
          #else
            cl = tint * (.22 + .51*gloss + .29*max(0.,key));
            cl += mix(trim,highlight,.32) * (gleam + .13*smoothstep(.62,.95,-r.y));
          #endif
        }
        if (rank > 4.5) {
          float h = localPos.y;
          if (length(localPos.xz) > .18) {
            float sector = abs(cos(6. * atan(localPos.z,localPos.x)));
            if (abs(h-.16)<.088 || abs(h-.30)<.024 || abs(h-.71)<.029) {
              cl = vec3(.015,.055,.12) + .13 * rim;
              if (abs(h-.16-.05*sector)<.019 || abs(h-.30)<.012 || abs(h-.71)<.016)
                cl = trim + vec3(.16,.08,.08);
            }
          }
        } else if (rank > 3.5) {
          float h = localPos.y;
          float angle = atan(localPos.z,localPos.x);
          float arch = abs(cos(8.*angle));
          float stripe = abs(h - .197 - .042 * arch);
          vec3 aqua = vec3(.08,.98,.92);
          if (length(localPos.xz) > .21 && (stripe < .014 || abs(h-.326)<.012 || abs(h-.704)<.012)) {
            cl = aqua + .22 * highlight;
          } else {
            cl += aqua * (.13 * pow(arch,8.) + .42 * rim);
          }
        }
        bool accent = false;
        #if GOLD
          accent = true;
        #else
          if (finish > 2.5 && length(localPos.xz) > .23) {
            // Inlaid collars and a diamond pattern on the grandmaster base.
            float y = localPos.y;
            accent = abs(y-.289)<.014 || abs(y-.732)<.011 || abs(y-.939)<.012;
            if (rank > 1.5) accent = accent || abs(y-.14)<.015 || abs(y-.048)<.009;
            if (rank > 2.5 && rank < 3.5 && abs(y-.195)<.044) {
              float wave = abs(cos(12.*atan(localPos.z,localPos.x)));
              accent = abs(y-.195)*24. + wave < .85;
            }
          }
        #endif
        if (accent) {
          vec3 metal = finish > 2.5 && rank > 1.5 ? vec3(1.,.69,.2) : trim;
          cl = metal*(.32+.76*sky+.28*max(0.,key)) + highlight*(window+.64*line+rim+.4*strip);
        }
      }
      cl += vec3(.52,.49,.46) * lobe(r,vec3(-.64,.81,.39),110.);
      cl += vec3(.66,.49,.35) * lobe(r,vec3(-.32,.32,-1.),22.);
      cl *= .57 + .43*smoothstep(.0,.13,height);
      #if MITRE
        if(abs((localPos.x+.07) - .64*(localPos.y-1.16)) < .023 && localPos.y>1.16 && localPos.y<1.459)
          cl *= .24;
      #endif
      cl += studioGlow * trim * (.08 + .52 * rim);
      if (galaxy > 0.) {
        vec3 dust = floor(localPos * 42.);
        float star = fract(sin(dot(dust,vec3(3.1,17.1,9.3)))*1531.);
        cl += vec3(.24,.09,.43)*(.6+.4*sin(height*12.+galaxy)) + step(.98,star)*vec3(.85);
      }
      if (cosmic > 0.) {
        vec2 p = vec2(localPos.x+localPos.z*.4,height-.65);
        float a = atan(p.y,p.x+.0001)+cosmic+length(p)*12.;
        float arm = pow(.5+.5*cos(a*3.),4.);
        float dust = fract(sin(dot(floor(localPos*68.),vec3(19.2,38.7,7.3)))*4573.);
        cl = cl*.73 + vec3(.26,.12,.58)*arm + step(.981,dust)*vec3(.7,1.,1.);
      }
      if (storm > 0.) {
        float z = height*25.;
        float arc = abs(localPos.x-.08*sin(z+storm)-.035*sin(z*3.1+storm));
        cl += vec3(.32,.85,1.)*(1.-smoothstep(.005,.028,arc))*(.58+.42*cos(storm));
      }
      if (starlight > 0.) {
        vec3 cell = floor(localPos*52.);
        float sparkle = step(.964,fract(sin(dot(cell,vec3(19.2,38.7,7.3)))*4573.));
        cl += sparkle * vec3(.8,1.,1.) + trim * rim * .58;
        gl_FragColor = vec4(cl,min(1.,.65 + rim*.65 + sparkle));
      } else gl_FragColor = vec4(cl, 1.);
    }`,
  })
}

function knight(add, body, metal) {
  // A sequence of oval cross sections follows the curve of the neck to the muzzle.
  function carve(sections, material) {
    const points = [],
      indices = [],
      sides = 28
    sections.forEach(([x, y, radius, width, angle], row) => {
      for (let i = 0; i < sides; i++) {
        const a = (i * Math.PI * 2) / sides
        const d = Math.cos(a) * radius
        points.push(x + Math.cos(angle) * d, y + Math.sin(angle) * d, Math.sin(a) * width)
        if (!row) continue
        const p = row * sides + i,
          q = row * sides + ((i + 1) % sides)
        indices.push(p - sides, p, q, p - sides, q, q - sides)
      }
    })
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
    g.setIndex(indices)
    g.computeVertexNormals()
    add(g, material)
  }
  carve(
    [
      [0, 0.28, 0.26, 0.23, 0],
      [0, 0.32, 0.29, 0.26, 0],
      [0, 0.4, 0.3, 0.262, 0],
      [0.018, 0.5, 0.27, 0.218, 0.1],
      [0.092, 0.63, 0.213, 0.16, 0.17],
      [0.13, 0.77, 0.177, 0.14, 0.25],
      [0.095, 0.93, 0.184, 0.146, 0.56],
      [0.028, 1.021, 0.18, 0.155, 1.02],
      [-0.075, 1.047, 0.168, 0.161, 1.58],
      [-0.16, 1.025, 0.148, 0.135, 2],
      [-0.217, 0.949, 0.106, 0.106, 2.24],
      [-0.31, 0.86, 0.089, 0.092, 2.34],
      [-0.36, 0.814, 0.103, 0.112, 2.41],
      [-0.406, 0.775, 0.095, 0.102, 2.52],
      [-0.423, 0.74, 0.071, 0.089, 2.52],
      [-0.43, 0.729, 0, 0, 2.52],
    ],
    body,
  )
  // Scalloped mane, ears, cheeks and eyes
  for (let i = 0; i < 10; i++) {
    const t = i / 9
    const x = 0.285 - 0.23 * t ** 3
    const y = 0.56 + 0.651 * t
    const mesh = add(new T.SphereGeometry(1, 16, 12), body, x, y, 0)
    mesh.scale.set(0.109, 0.074, 0.077)
    mesh.rotation.z = -0.85 + t * 0.78
  }
  for (const s of [-1, 1]) {
    const cheek = add(new T.SphereGeometry(1, 20, 16), body, -0.062, 0.951, s * 0.096)
    cheek.scale.set(0.127, 0.143, 0.078)
    const ear = add(new T.ConeGeometry(0.076, 0.241, 14), body, -0.087, 1.209, s * 0.076)
    ear.rotation.z = 0.29
    ear.rotation.x = s * 0.194
    add(new T.SphereGeometry(0.027, 12, 10), metal, -0.21, 1.044, s * 0.113)
    add(new T.SphereGeometry(0.017, 12, 10), metal, -0.412, 0.826, s * 0.074)
  }
}

function build(type, body, metal, mitre, omega = false) {
  const group = new T.Group()
  function add(geometry, material, x = 0, y = 0, z = 0) {
    const mesh = new T.Mesh(geometry, material)
    mesh.position.set(x, y, z)
    group.add(mesh)
    return mesh
  }
  function lathe(profile, material = body) {
    add(
      new T.LatheGeometry(
        profile.map(([r, y]) => new T.Vector2(r, y)),
        omega ? 8 : 48,
      ),
      material,
    )
  }
  function ball(radius, y, material = body) {
    if (omega) {
      const jewel = add(new T.OctahedronGeometry(radius * 1.12), material, 0, y, 0)
      jewel.scale.y = 1.16
    } else add(new T.SphereGeometry(radius, 36, 22), material, 0, y, 0)
  }
  function band(radius, y, thickness = 0.016) {
    lathe(
      [
        [radius - 0.02, y - thickness],
        [radius, y - thickness],
        [radius + 0.007, y - 0.005],
        [radius + 0.007, y + 0.006],
        [radius, y + thickness],
        [radius - 0.02, y + thickness],
      ],
      metal,
    )
  }

  if (omega) {
    // A cut pedestal with a double flight of outward-facing crystal blades.
    lathe([[0,0],[.36,0],[.41,.08],[.34,.16],[.28,.21],[.32,.26],[.25,.31],[0,.31]])
    band(.395,.096,.022)
    band(.304,.25)
    const blades = (n, r, y, length, tilt) => {
      for (let i=0; i<n; i++) {
        const a = i * Math.PI * 2/n
        const gem = add(new T.OctahedronGeometry(1), i%2 ? body : metal,
          r*Math.sin(a),y,r*Math.cos(a))
        gem.scale.set(.078,length*(i%2 ? .82 : 1),.072)
        gem.rotation.order = 'YXZ'
        gem.rotation.y = a
        gem.rotation.x = tilt
      }
    }
    blades(8,.248,.42,type === 'n' ? .19 : .28,.39)
    if (type === 'k' || type === 'q') blades(8,.28,1.29,.34,.36)
    if (type === 'b') blades(6,.22,1.08,.24,.46)
    if (type === 'r') blades(6,.29,1.01,.22,.33)
  } else lathe(plinth)
  band(0.374, 0.091)
  if (type === 'p') {
    lathe([
      [0.253, 0.304],
      [0.221, 0.342],
      [0.178, 0.424],
      [0.15, 0.537],
      [0.147, 0.636],
      [0.172, 0.691],
      [0.254, 0.704],
      [0.269, 0.722],
      [0.27, 0.741],
      [0.248, 0.757],
      [0.12, 0.789],
      [0, 0.789],
    ])
    ball(0.263, 0.982)
    group.scale.set(0.77, 0.733, 0.77)
  } else if (type === 'r') {
    lathe([
      [0.253, 0.304],
      [0.22, 0.348],
      [0.199, 0.46],
      [0.19, 0.76],
      [0.211, 0.797],
      [0.27, 0.813],
      [0.284, 0.836],
      [0.279, 0.861],
      [0.247, 0.872],
      [0.247, 0.901],
      [0.321, 0.942],
      [0.321, 1.038],
      [0.242, 1.052],
      [0.217, 1.039],
      [0.21, 1],
      [0, 1],
    ])
    band(0.253, 0.887)
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3
      const block = add(
        new T.BoxGeometry(0.172, 0.143, 0.116),
        body,
        0.264 * Math.sin(a),
        1.097,
        0.264 * Math.cos(a),
      )
      block.rotation.y = a
    }
    group.scale.set(0.94, 1, 0.94)
  } else if (type === 'n') {
    lathe([
      [0.257, 0.305],
      [0.22, 0.32],
      [0, 0.32],
    ])
    knight(add, body, metal)
    group.scale.set(0.93, 1, 0.93)
  } else {
    lathe([...stem, [0, 1.077]])
    band(0.208, 0.985)
    if (type === 'b') {
      lathe(
        [
          [0.095, 1.049],
          [0.161, 1.07],
          [0.203, 1.12],
          [0.222, 1.185],
          [0.217, 1.248],
          [0.183, 1.316],
          [0.113, 1.393],
          [0.052, 1.456],
          [0.018, 1.486],
          [0, 1.49],
        ],
        mitre,
      )
      ball(0.067, 1.502)
      group.scale.set(0.895, 0.9, 0.895)
    } else if (type === 'q') {
      const cup = [
        [0.141, 1.068],
        [0.129, 1.13],
        [0.141, 1.195],
        [0.18, 1.26],
        [0.238, 1.321],
        [0.29, 1.353],
        [0.292, 1.381],
        [0.227, 1.383],
        [0.181, 1.4],
        [0.132, 1.452],
        [0, 1.455],
      ]
      lathe(cup)
      band(0.289, 1.371)
      for (let i = 0; i < 10; i++) {
        const a = (i * Math.PI) / 5
        const point = add(
          new T.ConeGeometry(0.083, 0.175, 12),
          body,
          0.25 * Math.sin(a),
          1.401,
          0.25 * Math.cos(a),
        )
        point.quaternion.setFromUnitVectors(
          new T.Vector3(0, 1, 0),
          new T.Vector3(0.364 * Math.sin(a), 1, 0.364 * Math.cos(a)).normalize(),
        )
        add(new T.SphereGeometry(0.036, 12, 8), metal, 0.283 * Math.sin(a), 1.477, 0.283 * Math.cos(a))
      }
      ball(0.15, 1.387)
      ball(0.066, 1.579, metal)
    } else {
      lathe([
        [0.138, 1.061],
        [0.147, 1.129],
        [0.197, 1.217],
        [0.259, 1.307],
        [0.272, 1.366],
        [0.265, 1.396],
        [0.24, 1.41],
        [0.169, 1.416],
        [0.136, 1.444],
        [0.089, 1.464],
        [0, 1.471],
      ])
      band(0.268, 1.363)
      ball(0.072, 1.478)
      add(new T.BoxGeometry(0.086, 0.346, 0.09), metal, 0, 1.666, 0)
      add(new T.BoxGeometry(0.274, 0.082, 0.09), metal, 0, 1.71, 0)
      group.scale.set(1.035, 1, 1.035)
    }
  }
  group.scale.y *= 0.945
  return group
}

export function pieceLibrary() {
  const library = {}
  const palettes = {}
  for (const color of ['w', 'b']) {
    const palette = (palettes[color] = {
      finish: { value: 0 },
      starlight: { value: 0 },
      storm: { value: 0 }, cosmic: { value: 0 },
      galaxy: { value: 0 },
      studioGlow: { value: 0 },
      rank: { value: 0 },
      tint: { value: new T.Color() },
      trim: { value: new T.Color() },
    })
    const metal = glaze(palette, false, true)
    const body = glaze(palette, color === 'w', false)
    const mitre = glaze(palette, color === 'w', false, true)
    for (const type of 'pnbrqk') {
      library[color + type] = build(type, body, metal, mitre)
      let armor, stars
      Object.defineProperty(library,'titan'+color+type,{
        get() {
          if (armor) return armor
          armor = build(type, body, metal, mitre, true)
          const gear = new T.Group()
          gear.name = 'gear'
          for (let i=0;i<12;i++) {
            const a = i*Math.PI/6
            const tooth = new T.Mesh(new T.BoxGeometry(.115,.12,.08), i%2 ? body : metal)
            tooth.position.set(.35*Math.sin(a),.21,.35*Math.cos(a))
            tooth.rotation.y = a
            gear.add(tooth)
          }
          armor.add(gear)
          return armor
        }
      })
      Object.defineProperty(library,'eternity'+color+type,{
        get() {
          if (!stars) {
            const spectral = glaze(palette,color==='w',false)
            spectral.transparent = true
            stars = build(type,spectral,metal,spectral)
          }
          return stars
        }
      })
      let crystal
      Object.defineProperty(library, 'omega' + color + type, {
        get: () => crystal ??= build(type, body, metal, mitre, true),
      })
    }
  }
  function applySets(sets) {
    for (const color of ['w', 'b']) {
      const palette = palettes[color]
      const set = sets[color]
      palette.finish.value = { metal: 1, gem: 2, royal: 3 }[set.finish] || 0
      palette.starlight.value = set.id === "eternity" ? 1 : 0
      palette.storm.value = set.id === "thunderSet" ? 1 : 0
      palette.cosmic.value = set.id === "genesis" ? 1 : 0
      palette.galaxy.value = set.id === "infinity" ? 1 : 0
      palette.studioGlow.value = set.glow || 0
      palette.rank.value = { pro: 1, master: 2, grandmaster: 3, arena: 4, ultra: 5, sunforge: 3, phantom: 2, eclipse: 3, nova: 2 }[set.id] || 0
      if (set.finish) {
        palette.tint.value.set(color === 'w' ? set.light : set.dark).convertLinearToSRGB()
        palette.trim.value.set(set.accent).convertLinearToSRGB()
      }
    }
  }
  function cycleOmega(sets, time) {
    for (const side of ['w','b']) {
      if (sets[side].id === "thunderSet") palettes[side].storm.value = 1+time/180
      if (sets[side].id === "genesis") palettes[side].cosmic.value = 1+time/1450
      if (sets[side].id === 'infinity') palettes[side].galaxy.value = 1+time/650
      if (sets[side].id === 'voidLord') palettes[side].studioGlow.value = .48 + .25*Math.sin(time/460)
      if (sets[side].id !== 'omega') continue
      const hue = (time / 12000 + (side === 'w' ? .12 : .62)) % 1
      palettes[side].tint.value.setHSL(hue, .9, side === 'w' ? .76 : .145)
      palettes[side].trim.value.setHSL((hue+.08)%1, 1, .56)
    }
  }
  return { models: library, applySets, cycleOmega }
}
