const server = window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1"
	? "http://localhost:3000"
	: "https://video-conferencing-jzzx.onrender.com";


export default server;