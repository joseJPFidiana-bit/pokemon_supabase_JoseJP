const loginForm = document.querySelector('#login-form')
const errorMessage = document.querySelector('#error-message')

if (sessionStorage.getItem('access_token')){
    window.location.href = 'pokemon.html'
}

loginForm.addEventListener('submit',async (e) => {
    e.preventDefault()
    errorMessage.textContent = ''

    const email = document.querySelector('#nick').value.trim()
    const password = document.querySelector('#pass').value

    try {
        const respuesta = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`,{
            method: 'POST',
            headers: {
                'apikey': SUPABASE_KEY,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({email,password})
        })

        const data = await respuesta.json()

        if (!respuesta.ok){
            throw new Error(data.error_description ||data.msg ||'Credenciales incorrectas')
        }

        sessionStorage.setItem('access_token',data.access_token)
        sessionStorage.setItem('user_email',data.user.email)
        window.location.href = 'pokemon.html'
    } catch (error) {
        errorMessage.textContent = `${error.message}`
    }
})