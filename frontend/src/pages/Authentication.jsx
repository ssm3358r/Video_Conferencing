import * as React from 'react';
import Avatar from '@mui/material/Avatar';
import Button from '@mui/material/Button';
import CssBaseline from '@mui/material/CssBaseline';
import TextField from '@mui/material/TextField';
// import FormControlLabel from '@mui/material/FormControlLabel';
// import Link from '@mui/material/Link';
import Paper from '@mui/material/Paper';
import Box from '@mui/material/Box';
import Grid from '@mui/material/Grid';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import { createTheme, ThemeProvider } from '@mui/material/styles';
import { AuthContext } from '../contexts/AuthContext';
import { Snackbar } from '@mui/material';

// TODO remove, this demo shouldn't need to reset the theme.

const defaultTheme = createTheme({
    palette: {
        primary: {
            main: '#00a99d',
        },
        secondary: {
            main: '#ff6b4a',
        },
    },
    typography: {
        fontFamily: 'Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    },
    shape: {
        borderRadius: 14,
    },
});

export default function Authentication() {



 const [username, setUsername] = React.useState("");
const [password, setPassword] = React.useState("");
const [name, setName] = React.useState("");
const [error, setError] = React.useState("");
const [message, setMessage] = React.useState("");



    const [formState, setFormState] = React.useState(0);

    const [open, setOpen] = React.useState(false)


    const { handleRegister, handleLogin } = React.useContext(AuthContext);

    let handleAuth = async () => {
        try {
            setError("");
            if (formState === 0) {
                await handleLogin(username, password)
            }
            if (formState === 1) {
                const result = await handleRegister(name, username, password);
                setUsername("");
                setMessage(result);
                setOpen(true);
                setError("")
                setFormState(0)
                setPassword("")
            }
        } catch (err) {
            console.log(err);
            setError(err.response?.data?.message || "Unable to connect to the server. Please try again.");
        }
    }


    return (
        <ThemeProvider theme={defaultTheme}>

            <Grid container component="main" className="authPage" sx={{ minHeight: '100vh' }}>
                <CssBaseline />
                <Grid
                    size={{ xs: 12, md: 8 }}
                    className="authHeroPanel"
                    sx={{
                        backgroundImage: `linear-gradient(135deg, rgba(7, 29, 43, 0.92), rgba(0, 169, 157, 0.68)), url("/background.png")`,
                        backgroundRepeat: 'no-repeat',
                        backgroundSize: 'cover',
                        backgroundPosition: 'center',
                    }}
                >
                    <Box className="authHeroContent">
                        <p className="heroEyebrow">Connectify</p>
                        <h1>Meet clearly, wherever your people are.</h1>
                        <p>Sign in to start secure rooms, rejoin recent calls, and keep every conversation moving.</p>
                    </Box>
                </Grid>
                <Grid
                    size={{ xs: 12, md: 4 }}
                    component={Paper}
                    elevation={0}
                    className="authFormPanel"
                    square>

                    <Box
                        className="authCard"
                        sx={{
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                        }}
                    >
                        <Avatar sx={{ m: 1, bgcolor: 'secondary.main', width: 52, height: 52 }}>
                            <LockOutlinedIcon />
                        </Avatar>
                        <h2>{formState === 0 ? "Welcome back" : "Create your account"}</h2>
                        <p className="authSubtext">{formState === 0 ? "Log in to continue to Connectify." : "Join Connectify and start your first meeting."}</p>

                        <div className="authTabs">
                            <Button variant={formState === 0 ? "contained" : ""} onClick={() => { setFormState(0) }}>
                                Sign In
                            </Button>
                            <Button variant={formState === 1 ? "contained" : ""} onClick={() => { setFormState(1) }}>
                                Sign Up
                            </Button>
                        </div>

                        <Box component="form" noValidate className="authForm" sx={{ mt: 1 }}>
                            {formState === 1 ? <TextField
                                margin="normal"
                                required
                                fullWidth
                                id="fullname"
                                label="Full Name"
                                name="fullname"
                                value={name}
                                
                                onChange={(e) => setName(e.target.value)}
                            /> : <></>}

                            <TextField
                                margin="normal"
                                required
                                fullWidth
                                id="username"
                                label="Username"
                                name="username"
                                value={username}
                                autoFocus
                                onChange={(e) => setUsername(e.target.value)}

                            />
                            <TextField
                                margin="normal"
                                required
                                fullWidth
                                name="password"
                                label="Password"
                                value={password}
                                type="password"
                                onChange={(e) => setPassword(e.target.value)}

                                id="password"
                            />

                            <p style={{ color: "red" }}>{error}</p>

                            <Button
                                type="button"
                                fullWidth
                                variant="contained"
                                sx={{ mt: 3, mb: 2 }}
                                onClick={handleAuth}
                            >
                                {formState === 0 ? "Login " : "Register"}
                            </Button>

                        </Box>
                    </Box>
                </Grid>
            </Grid>

            <Snackbar

                open={open}
                autoHideDuration={4000}
                message={message}
            />

        </ThemeProvider>
    );
}
