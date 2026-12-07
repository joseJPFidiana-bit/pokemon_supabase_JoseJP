// Escribe aquí tu programa
const token = sessionStorage.getItem('access_token')
const miEmail = sessionStorage.getItem('user_email')

if(!token) window.location.replace('index.html')
else document.querySelector('#user-info').textContent = `Jugador: ${miEmail}`




//Estado de la partida
let equipoJugador1 = []
let equipoJugador2 = []
let turno = 1

//Estado multijugador online
let modoOnline = false
let salaId = null
let miNumeroJugador = 1
let intervaloEspera = null
let logAnterior = ''
let timeoutRivalLocal = null
let cachePokemons = null
let enviandoAtaque = false
let partidaTerminada = false

//Tabla de efectividad de tipo

const TABLA_TIPOS = {
    Normal:    { Fantasma: 0 },
    Fuego:     { Planta: 2, Agua: 0.5, Fuego: 0.5 },
    Agua:      { Fuego: 2, Planta: 0.5, Agua: 0.5 },
    Planta:    { Agua: 2, Fuego: 0.5, Planta: 0.5, Volador: 0.5, Veneno: 0.5 },
    Eléctrico: { Agua: 2, Volador: 2, Planta: 0.5, Eléctrico: 0.5 },
    Lucha:     { Normal: 2, Volador: 0.5, Psíquico: 0.5, Veneno: 0.5, Fantasma: 0 },
    Psíquico:  { Lucha: 2, Veneno: 2, Psíquico: 0.5 },
    Fantasma:  { Fantasma: 2, Psíquico: 2, Normal: 0 },
    Volador:   { Planta: 2, Lucha: 2, Eléctrico: 0.5 }
}

document.querySelector('#btn-logout').addEventListener('click',logout)
document.querySelector('#btn-modo-local').addEventListener('click',iniciarModoLocal)
document.querySelector('#btn-crear-sala').addEventListener('click',crearSalaOnline)
document.querySelector('#btn-unirse-sala').addEventListener('click', () => unirseSalaOnline())


// 1. Calculo de Daño segun tabla tipos

function calcularDanioConTipos(ataque,defensor){
    const tipoAtaque = ataque.tipo || 'Normal'
    const tipoDefensor = (defensor.tipo || 'Normal').split('/')
    const relaciones = TABLA_TIPOS[tipoAtaque] || {}

    let multiplicador = 1
    tipoDefensor.forEach(tipoDef => {
        const t = tipoDef.trim()
        if (relaciones[t] !== undefined){
            multiplicador *= relaciones[t]
        } 
    });
    const daniofinal = Math.round(ataque.daño * multiplicador)
    let textoEficacia = ''

    if (multiplicador === 0) textoEficacia = `¡No afecta a ${defensor.nombre}!`
    else if (multiplicador > 1) textoEficacia = '¡Es super eficaz!'
    else if (multiplicador < 1) textoEficacia = 'No es muy eficaz . . . '

    return {daniofinal,textoEficacia}
}

const pokemonRespaldo = [
    {
        nombre: 'Pikachu', tipo: 'Eléctrico', fuerza: 35, vida: 100,
        imagen: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/25.png',
        ataques: [
            { nombre: 'Impactrueno', tipo: 'Eléctrico', daño: 25 },
            { nombre: 'Ataque Rápido', tipo: 'Normal', daño: 20 },
            { nombre: 'Rayo', tipo: 'Eléctrico', daño: 40 }
        ]
    },
    {
        nombre: 'Charizard', tipo: 'Fuego/Volador', fuerza: 50, vida: 120,
        imagen: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/6.png',
        ataques: [
            { nombre: 'Ascuas', tipo: 'Fuego', daño: 25 },
            { nombre: 'Tajo Aéreo', tipo: 'Volador', daño: 35 },
            { nombre: 'Lanzallamas', tipo: 'Fuego', daño: 50 }
        ]
    },
    {
        nombre: 'Bulbasaur', tipo: 'Planta/Veneno', fuerza: 30, vida: 110,
        imagen: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/1.png',
        ataques: [
            { nombre: 'Placaje', tipo: 'Normal', daño: 20 },
            { nombre: 'Látigo Cepa', tipo: 'Planta', daño: 30 },
            { nombre: 'Rayo Solar', tipo: 'Planta', daño: 45 }
        ]
    },
    {
        nombre: 'Squirtle', tipo: 'Agua', fuerza: 32, vida: 105,
        imagen: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/7.png',
        ataques: [
            { nombre: 'Placaje', tipo: 'Normal', daño: 20 },
            { nombre: 'Pistola Agua', tipo: 'Agua', daño: 32 },
            { nombre: 'Hidrobomba', tipo: 'Agua', daño: 45 }
        ]
    },
    {
        nombre: 'Gengar', tipo: 'Fantasma', fuerza: 45, vida: 95,
        imagen: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/94.png',
        ataques: [
            { nombre: 'Lengüetazo', tipo: 'Fantasma', daño: 25 },
            { nombre: 'Psíquico', tipo: 'Psíquico', daño: 38 },
            { nombre: 'Bola Sombra', tipo: 'Fantasma', daño: 48 }
        ]
    },
    {
        nombre: 'Snorlax', tipo: 'Normal', fuerza: 40, vida: 150,
        imagen: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/143.png',
        ataques: [
            { nombre: 'Golpe Cabeza', tipo: 'Normal', daño: 28 },
            { nombre: 'Demolición', tipo: 'Lucha', daño: 38 },
            { nombre: 'Hiperrayo', tipo: 'Normal', daño: 52 }
        ]
    }
]


// 2. Obtener pokemons y repartir equipos
async function obtenerListaPokemons() {

    if (cachePokemons)return cachePokemons

    try {
        const res = await fetch(`${SUPABASE_URL}/rest/v1/pokemon?select=*`,{
        method: 'GET',
        headers: {
            'apikey': SUPABASE_KEY,
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
        }
    })

    if (res.status === 401){
        sessionStorage.clear()
        window.location.replace('index.html')
        return pokemonRespaldo
    }

    const dato = await res.json()
    
    if (res.ok && Array.isArray(dato) && dato.length >= 6){
        cachePokemons = dato
        return cachePokemons
    }
    return pokemonRespaldo
    
} catch (error) {
    return pokemonRespaldo
}}

function repartirEquipos(todosLosPokemons) {
    const mezclados = [...todosLosPokemons].sort(()=> Math.random() - 0.5)
    equipoJugador1 = mezclados.slice(0,3).map(p => ({...p,vidaMax: p.vida}))
    equipoJugador2 = mezclados.slice(3,6).map(p => ({...p,vidaMax: p.vida}))
}

// 3. Modo Locar (Vs CPU)

async function iniciarModoLocal() {

    detenerVigilanciaTurno()
    clearTimeout(timeoutRivalLocal)
    modoOnline = false
    salaId = null
    miNumeroJugador = 1
    turno = 1
    logAnterior= ''
    partidaTerminada = false
    sessionStorage.removeItem("sala_id")
    sessionStorage.removeItem('mi_numero_jugador')
    document.querySelector('#log').innerHTML=''
    document.querySelector('#info-sala').textContent = 'Modo Local (vs CPU)'
    
    const listaTotal = await obtenerListaPokemons()
    repartirEquipos(listaTotal)
    
    escribirLog('Modo Local iniciado. ¡Elige un ataque, Jugador 1!')
    renderizarTodo(true)
}

function turnoJugadorLocal(ataqueElegido){
    if (turno !== 1) return

    const atacante = equipoJugador1.find(p => p.vida > 0)
    const defensor = equipoJugador2.find(p => p.vida > 0)
    if (!atacante || !defensor) return

    const {daniofinal,textoEficacia} = calcularDanioConTipos(ataqueElegido,defensor)
    defensor.vida -= daniofinal

    escribirLog(`[J1] ${atacante.nombre} usa ${ataqueElegido.nombre} (${ataqueElegido.tipo || 'Normal'}) contra ${defensor.nombre} (-${daniofinal} vida).${textoEficacia}`)

    if (defensor.vida <= 0){
        escribirLog(`¡${defensor.nombre} del Jugador 2 se ha debilitado!`)
    }

    if (comprobarFinJuegoLocal()){
        partidaTerminada = true
        renderizarTodo(false)
        return
    }
    turno = 2
    renderizarTodo(false)
    clearTimeout(timeoutRivalLocal)
    timeoutRivalLocal = setTimeout(turnoRivalLocal,1200)
}

function turnoRivalLocal(){

    if(modoOnline || turno !== 2 || partidaTerminada) return

    const atacante = equipoJugador2.find(p => p.vida > 0)
    const defensor = equipoJugador1.find(p => p.vida > 0)
    if (!atacante || !defensor) return

   const listaAtaques = atacante.ataques || [{ nombre: 'Placaje', tipo: 'Normal', daño: atacante.fuerza }];
   const ataqueRival = listaAtaques[Math.floor(Math.random() * listaAtaques.length)];

   const { daniofinal, textoEficacia } = calcularDanioConTipos(ataqueRival, defensor);
   defensor.vida -= daniofinal;

   escribirLog(`[J2] ${atacante.nombre} usa ${ataqueRival.nombre} (${ataqueRival.tipo || 'Normal'}) contra ${defensor.nombre} (-${daniofinal} vida).${textoEficacia}`)

   if (defensor.vida <= 0){
    escribirLog(`¡Tu ${defensor.nombre} se ha debilitado!`)
   }

   if(comprobarFinJuegoLocal()){
    partidaTerminada = true
    renderizarTodo(false)
    return
   }
   turno = 1
   renderizarTodo(true)
}

function comprobarFinJuegoLocal(){
    if (equipoJugador2.every(p=> p.vida <= 0)){
        escribirLog('¡VICTORIA! Has derrotado a los 3 Pokemons del rival.')
        return true
    }

    if (equipoJugador1.every(p=> p.vida <= 0)){
        escribirLog('Derrota... Todos tus pokemons han sido debilidatos.')
        return true
    }
    return false
}

// 4. Modo Online

async function crearSalaOnline() {
    detenerVigilanciaTurno()
    clearTimeout(timeoutRivalLocal)
    logAnterior=''
    partidaTerminada = false
    document.querySelector('#log').innerHTML = ''

    const listaTotal = await obtenerListaPokemons()
    repartirEquipos(listaTotal)

    try {
        const res = await fetch(`${SUPABASE_URL}/rest/v1/partidas`,{
            method: 'POST',
            headers: {
            'apikey': SUPABASE_KEY,
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json',
            'Prefer': 'return=representation'
        },
        body: JSON.stringify({
            jugador1: miEmail,
            equipo_j1: equipoJugador1,
            equipo_j2: equipoJugador2,
            turno: 1,
            estado: 'esperando',
            ultimo_log: `Sala creada por ${miEmail}. Esperando al jugador 2...`
        })
    })

    const data = await res.json()
    if (!res.ok || !Array.isArray(data) || !data.length) throw new Error(data.message || 'Error al crear sala') 

    modoOnline = true
    miNumeroJugador = 1
    salaId = data[0].id
    sessionStorage.setItem('sala_id',salaId)
    sessionStorage.setItem('mi_numero_jugador','1')

    document.querySelector('#info-sala').textContent = `Sala #${salaId} (Eres Jugador 1)`
    escribirLog(`Sala #${salaId} creada. Pasa este numero al Jugador 2`)
    renderizarTodo(false)

    iniciarVigilanciaTurno()
    } catch (error) {
        escribirLog(`${error.message}`)
    }
}

async function unirseSalaOnline(idForzado = null) {
    const idIntroducido = (idForzado ?? document.querySelector('#input-sala-id').value).toString().trim()
    if (!idIntroducido) return alert('Introduce el numero de la sala')

    detenerVigilanciaTurno()
    clearTimeout(timeoutRivalLocal)
    logAnterior= ''
    partidaTerminada= false
    document.querySelector('#log').innerHTML = ''

    try {
        const resGet = await fetch(`${SUPABASE_URL}/rest/v1/partidas?id=eq.${idIntroducido}&select=*`,{
            headers: {
            'apikey': SUPABASE_KEY,
            'Authorization': `Bearer ${token}`
            },
        })

        const salas = await resGet.json()
        if (!resGet.ok || !Array.isArray(salas) || !salas.length) throw new Error('Sala no encontrada')

        let partida = salas[0]

        if(partida.jugador1 === miEmail) miNumeroJugador = 1
        else if (partida.jugador2 === miEmail) miNumeroJugador = 2
        else if (partida.estado === 'esperando' && !partida.jugador2) {
            const resPatch = await fetch(`${SUPABASE_URL}/rest/v1/partidas?id=eq.${idIntroducido}&estado=eq.esperando&jugador2=is.null`,
                {
                method: 'PATCH',
                headers:{
                'apikey': SUPABASE_KEY,
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json',
                'Prefer': 'return=representation'
                },
                body: JSON.stringify({
                    jugador2: miEmail,
                    estado: 'jugando',
                    ultimo_log: `${miEmail} se ha unido como Jugador 2. ¡Empieza el Jugador 1!`
                })
            })



        

        const dataPatch = await resPatch.json()
        if (!resPatch.ok || !Array.isArray(dataPatch) ||!dataPatch.length) throw new Error('Sala no encontrada')

        miNumeroJugador = 2
        partida = dataPatch[0]
        
  
        } 
        else throw new Error('La sala ya esta completa o ha terminado')

        modoOnline = true
        salaId = partida.id
        sessionStorage.setItem('sala_id',salaId)
        sessionStorage.setItem('mi_numero_jugador',String(miNumeroJugador))
        document.querySelector('#info-sala').textContent = `Sala #${salaId} (Eres Jugador ${miNumeroJugador})`
        actualizarDesdeServidor(partida)
    }catch (error){
        escribirLog(`${error.message}`)
    }
}

function detenerVigilanciaTurno(){
    clearTimeout(intervaloEspera)
    intervaloEspera = null
}

function iniciarVigilanciaTurno() {

    detenerVigilanciaTurno()
    if(!modoOnline || !salaId || partidaTerminada)return

    intervaloEspera = setTimeout(async () => {
        if(!modoOnline || !salaId || partidaTerminada)return
        if (document.hidden){
            iniciarVigilanciaTurno()
            return
        }

        try {
        const res = await fetch(`${SUPABASE_URL}/rest/v1/partidas?id=eq.${salaId}&select=*`, {
        headers: {
        'apikey': SUPABASE_KEY,
        'Authorization': `Bearer ${token}`
        }
    })

    if (res.status === 401){
        detenerVigilanciaTurno()
        sessionStorage.clear()
        window.location.replace('index.html')
        return
    }

    const data = await res.json()
    if(!res.ok || !Array.isArray(data)){
        detenerVigilanciaTurno()
        escribirLog('Error al consultar la sala. Vigilancia detenida')
        return
    }

    if (data.length && !enviandoAtaque)actualizarDesdeServidor(data[0])
    else iniciarVigilanciaTurno()
    
    }catch (error){
        detenerVigilanciaTurno()
        escribirLog('Error de conexion con la sala.')
    }},3000)
}

function actualizarDesdeServidor(partida){
    equipoJugador1 = partida.equipo_j1
    equipoJugador2 = partida.equipo_j2
    turno = partida.turno
    
    if (partida.ultimo_log && partida.ultimo_log !== logAnterior){
        escribirLog(partida.ultimo_log)
        logAnterior = partida.ultimo_log
    }
    if (partida.estado === 'terminado'){
        partidaTerminada = true
        detenerVigilanciaTurno()//*
        renderizarTodo(false)
        return
    }

    const esMiTurno = (partida.estado === 'jugando') && (partida.turno === miNumeroJugador)
    renderizarTodo(esMiTurno)

    if (!esMiTurno)iniciarVigilanciaTurno()
    else detenerVigilanciaTurno()
}

async function atacarOnline(ataqueElegido) {

    if (enviandoAtaque || partidaTerminada) return
    enviandoAtaque = true
    detenerVigilanciaTurno()


    const soyJ1 = miNumeroJugador === 1
    const atacante = (soyJ1 ? equipoJugador1 : equipoJugador2).find(p => p.vida > 0)
    const defensor = (soyJ1 ? equipoJugador2 : equipoJugador1).find(p => p.vida > 0)
    if (!atacante || !defensor){
        enviandoAtaque = false
        return
    } 

    const vidaAnterior = defensor.vida
    const {daniofinal,textoEficacia} = calcularDanioConTipos(ataqueElegido,defensor)
    defensor.vida -= daniofinal

    let mensaje = `[J${miNumeroJugador}] ${atacante.nombre} usa ${ataqueElegido.nombre} (${ataqueElegido.tipo || 'Normal'}) contra ${defensor.nombre} (-${daniofinal} vida).${textoEficacia}`
    if (defensor.vida <= 0) mensaje += `¡${defensor.nombre} debilitado!`

    const rivalSinPokemons = (soyJ1 ? equipoJugador2 : equipoJugador1).every(p => p.vida <= 0)
    const nuevoEstado = rivalSinPokemons? 'terminado' : 'jugando'

    if (rivalSinPokemons) mensaje += `¡Gana el Jugador ${miNumeroJugador}!`

    renderizarTodo(false)

    try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/partidas?id=eq.${salaId}`, {
    method: 'PATCH',
    headers: {
      'apikey': SUPABASE_KEY,
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      equipo_j1: equipoJugador1,
      equipo_j2: equipoJugador2,
      turno: soyJ1 ? 2 : 1,
      estado: nuevoEstado,
      ultimo_log: mensaje
    })
    })
    if (!res.ok) throw new Error ('No se pudo enviar el ataque')

        logAnterior = mensaje
        escribirLog(mensaje)

        if (nuevoEstado === 'terminado'){
            partidaTerminada = true
            detenerVigilanciaTurno()
        } else iniciarVigilanciaTurno()
    } catch (error) {
        defensor.vida = vidaAnterior
        escribirLog(`${error.message}`)
        renderizarTodo(true)
    } finally {
        enviandoAtaque = false
    }
}

// 5. Renderizar

function renderizarTodo(puedeAtacar){
    renderizarEquipos()
    renderizarBotonesAtaque(puedeAtacar)
}

function renderizarEquipos(){
    const activoJ1 = equipoJugador1.find(p=>p.vida>0)
    const activoJ2 = equipoJugador2.find(p=>p.vida>0)

    document.querySelector('#equipo-j1').innerHTML = equipoJugador1.map(p => `
    <div class="pokemon-card ${p === activoJ1 ? 'active' : '' } ${p.vida <=0? 'fainted':''}">
        <img src="${p.imagen || ''}" alt="${p.nombre}" class="pokemon-img">
        <div>
            <strong> ${p.nombre} </strong> (${p.tipo || 'Normal'}) <br>
            Vida: ${Math.max(0,p.vida)} / ${p.vidaMax}
        </div>
    </div>  
        `).join('')

     document.querySelector('#equipo-j2').innerHTML = equipoJugador2.map(p => `
    <div class="pokemon-card ${p === activoJ2 ? 'active' : ''} ${p.vida <= 0 ? 'fainted' : ''}">
        <img src="${p.imagen || ''}" alt="${p.nombre}" class="pokemon-img">
        <div>
            <strong>${p.nombre}</strong> (${p.tipo || 'Normal'})<br>
            Vida: ${Math.max(0, p.vida)} / ${p.vidaMax}
        </div>
    </div>
  `).join('')

}

function renderizarBotonesAtaque(puedeAtacar){
    const contenedor = document.querySelector('#botones-ataque')
    const titulo = document.querySelector('#titulo-ataques')
    const miEquipo = (modoOnline && miNumeroJugador === 2) ? equipoJugador2 : equipoJugador1
    const miPokemonActivo = miEquipo.find(p => p.vida > 0)

    if (!miPokemonActivo){
        titulo.textContent = 'No te quedan Pokemons disponibles'
        contenedor.innerHTML = ''
        return
    }

    if (partidaTerminada) {
        titulo.textContent= 'Combate Finalizado'
    } else {
        titulo.textContent = puedeAtacar ? `Turno de ${miPokemonActivo.nombre} - Elige un ataque: ` : `Esperando turno . . . (Activo: ${miPokemonActivo.nombre})`
    }
    const listaAtaques = miPokemonActivo.ataques || [{ nombre: 'Ataque Basico' , tipo: 'Normal' , daño: miPokemonActivo.fuerza}]

    contenedor.innerHTML = listaAtaques.map((ataque,index) => `
    <button class="btn-ataque-item" data-index="${index}" ${!puedeAtacar ? 'disabled' : '' }>
        ${ataque.nombre} [${ataque.tipo || 'Normal'}] (${ataque.daño})
    </button>
    `).join('')

    contenedor.querySelectorAll('.btn-ataque-item').forEach(btn => {
        btn.addEventListener('click',() => {
            const idx = btn.getAttribute('data-index')
            const ataqueSeleccionado = listaAtaques[idx]
            if (modoOnline) atacarOnline(ataqueSeleccionado)
            else turnoJugadorLocal(ataqueSeleccionado)
        })
    })

}

function escribirLog(mensaje) {
    const log = document.querySelector('#log')
    log.innerHTML += `<div> >${mensaje} </div>`
    log.scrollTop = log.scrollHeight
}

function logout() {
    detenerVigilanciaTurno()
    clearTimeout(timeoutRivalLocal)
    const userToken = sessionStorage.getItem('access_token')

    fetch(`${SUPABASE_URL}/auth/v1/logout`, {
    method: 'POST',
    headers: {
      'apikey': SUPABASE_KEY,
      'Authorization': `Bearer ${userToken}`,
      'Content-Type': 'application/json'
    }
  }).finally(() => {
    sessionStorage.clear();
    window.location.href = 'index.html';
  })
}

if (token){
    const salaGuardada = sessionStorage.getItem('sala_id')
    if (salaGuardada){
        unirseSalaOnline(salaGuardada)
    } else iniciarModoLocal()
}
