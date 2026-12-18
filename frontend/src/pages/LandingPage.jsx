import "../App.css"
import { Link, useNavigate } from 'react-router-dom'
export default function LandingPage() {


    const router = useNavigate();

    return (
        <div className='landingPageContainer'>
            <nav>
                <div className='navHeader'>
                    <h2>Connectify</h2>
                </div>
                <div className='navlist'>
                    <p onClick={() => {
                        router("/aljk23")
                    }}>Join as Guest</p>
                    <p onClick={() => {
                        router("/auth")

                    }}>Register</p>
                    <div onClick={() => {
                        router("/auth")

                    }} role='button'>
                        <p>Login</p>
                    </div>
                </div>
            </nav>


            <div className="landingMainContainer">
                <div className="landingHeroContent">
                    <p className="heroEyebrow">Modern video meetings for everyone</p>
                    <h1><span>Connect</span> faster with the people who matter</h1>

                    <p>Connectify makes every meeting feel simple, clear, and close.</p>
                    <div className="heroHighlights">
                        <span>HD calls</span>
                        <span>Fast joining</span>
                        <span>Guest access</span>
                    </div>
                    <div role='button'>
                        <Link to={"/auth"}>Get Started</Link>
                    </div>
                </div>
                <div className="landingHeroVisual">

                    <img src="/mobile.png" alt="" />

                </div>
            </div>



        </div>
    )
}
