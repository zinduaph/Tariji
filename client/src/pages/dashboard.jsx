import { DollarSign, User, Package, Phone } from "lucide-react"
import { useContext, useState, useEffect } from "react"
import { useNavigate } from "react-router-dom"
import { shopContext } from "../context/shopContext"
import axios from "axios"
import toast from "react-hot-toast"

const Dashbord = () => {
    const {userName, plan, backendUrl, token, isVendor} = useContext(shopContext)
    const navigate = useNavigate()
    const [orders, setOrders] = useState([])
    const [summary, setSummary] = useState(null)
    const [loading, setLoading] = useState(false)
    const [initialLoading, setInitialLoading] = useState(true)
    const [account, setAccount] = useState('')
    const [accountLoading, setAccountLoading] = useState(false)
    const [accountSaving, setAccountSaving] = useState(false)
    // Check token and vendor status on mount
    useEffect(() => {
        const checkAuth = () => {
            // First check localStorage directly (synch)
            const storedToken = localStorage.getItem('token')
            
            // If no stored token and no context token, redirect to login
            if (!storedToken && !token) {
                navigate('/login')
                return
            }
            
            // Give context time to load token and isVendor
            setTimeout(() => {
                setInitialLoading(false)
            }, 100)
        }
        
        checkAuth()
    }, [token, navigate])
    
    // Redirect non-vendors to home
    useEffect(() => {
        if (!initialLoading && token && isVendor === false) {
            navigate('/')
        }
    }, [initialLoading, token, isVendor, navigate])
    
    // Fetch purchases from lipaNaMpesa model
    const fetchPurchases = async () => {
        try {
            setLoading(true)
            const response = await axios.get(
                `${backendUrl}/api/delivery/all-orders`,
                { headers: { Authorization: `Bearer ${token}` } }
            )
            if (response.data.success) {
                setOrders(response.data.orders)
                setSummary(response.data.summary)
            }
        } catch (error) {
            if (error.response?.status === 401) {
                localStorage.removeItem('token')
                navigate('/login')
            }
            console.error('Error fetching purchases:', error)
            toast.error('Failed to fetch purchases')
        } finally {
            setLoading(false)
        }
    }
      // format date function for getting the purchase date and time in a redable fromat
    const formatDate = (dateString) => {
        const date = new Date(dateString)
        return date.toLocaleDateString('en-us', {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',

        })
    }

    const accountRequestConfig = {
        headers: { Authorization: `Bearer ${token}` }
    }

    const getAccount = async () => {
        try {
            setAccountLoading(true)
            const response = await axios.get(
                `${backendUrl}/api/account/get-account`,
                accountRequestConfig
            )
            if (response.data.success) {
                setAccount(response.data.account?.phoneNumber?.toString() || '')
            }
        } catch (error) {
            console.error('Error fetching payout account:', error)
            toast.error('Failed to load payout phone number')
        } finally {
            setAccountLoading(false)
        }
    }

    const addAccount = async (event) => {
        event.preventDefault()
        try {
            setAccountSaving(true)
            const response = await axios.post(
                `${backendUrl}/api/account/add-account`,
                { phoneNumber: account },
                accountRequestConfig
            )
            if (response.data.success) {
                setAccount(response.data.account.phoneNumber.toString())
                toast.success('Payout phone number saved')
            }
        } catch (error) {
            toast.error(error.response?.data?.message || 'Failed to save payout phone number')
        } finally {
            setAccountSaving(false)
        }
    }
    
    useEffect(() => {
        if (!initialLoading && token) {
            fetchPurchases()
            getAccount()
        }
    }, [initialLoading, token, navigate])
    
    // Send download link for a product
    
    if (initialLoading) {
        return (
            <div className="min-h-screen bg-black flex items-center justify-center">
                <p className="text-white">Loading...</p>
            </div>
        )
    }
    
    return (
        <>
        <div className="mt-24 md:mt-30">

           <section className="relative mx-4 mt-6 overflow-hidden rounded-2xl border border-orange-500/20 bg-gradient-to-br from-gray-950 via-gray-900 to-orange-950 p-6 shadow-xl md:mx-6 md:p-8">
            <div aria-hidden="true" className="pointer-events-none absolute -right-12 -top-16 h-56 w-56 rounded-full bg-orange-500/10 blur-3xl" />
            <div className="relative flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-4">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-orange-400/30 bg-orange-500/10">
                  <User size={28} className="text-orange-400" />
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-gray-400">Seller dashboard</p>
                  <h1 className="mt-1 text-2xl font-bold text-white md:text-3xl">
                    Welcome back, <span className="text-orange-400">{userName || 'Seller'}</span>
                  </h1>
                  <p className="mt-1 text-sm text-gray-400">Here’s how your store is performing.</p>
                </div>
              </div>

              <div className="flex w-fit items-center gap-3 rounded-xl border border-white/10 bg-white/5 px-4 py-3">
                <span className="h-2.5 w-2.5 rounded-full bg-orange-400 shadow-[0_0_12px_rgba(251,146,60,0.8)]" />
                <div>
                  <p className="text-xs font-medium text-gray-400">Current plan</p>
                  <p className="font-semibold capitalize text-white">{plan || 'Starter'}</p>
                </div>
              </div>
            </div>
           </section>

            <hr className="text-orange-500 w-full"/>
            
          <h2 className="text-2xl mt-2 md:text-3xl font-semibold flex justify-center">Products sold</h2>

          <section className="mt-6 mx-4 md:mx-5 max-w-xl border border-gray-300 rounded-md p-5 shadow-sm">
            {(!accountLoading && !accountSaving && !account) && (
                <p className="text-red-600 font-semibold text-lg">You haven't added a payout phone number yet. Please add one to receive your earnings.</p>
            )}
            <h3 className="text-xl font-semibold flex items-center gap-2">
                <Phone className="text-orange-500" size={22} />
                Payout phone number
            </h3>
            <p className="text-sm text-gray-600 mt-1">This M-Pesa number will receive your earnings.</p>
            <form onSubmit={addAccount} className="mt-4 flex flex-col sm:flex-row gap-3">
                <input
                    type="tel"
                    name="phoneNumber"
                    value={account}
                    onChange={(event) => setAccount(event.target.value)}
                    placeholder="e.g. 0712345678"
                    pattern="(07|01)[0-9]{8}|254[0-9]{9}"
                    required
                    disabled={accountLoading || accountSaving}
                    className="flex-1 border border-gray-400 rounded-md px-3 py-2 outline-none focus:border-orange-500"
                />
                <button
                    type="submit"
                    disabled={accountLoading || accountSaving}
                    className="bg-orange-500 text-white rounded-md px-5 py-2 disabled:opacity-50"
                >
                    {accountSaving ? 'Saving...' : 'Save number'}
                </button>
            </form>
          </section>

          <div className="mt-6 flex p-4 flex-col md:flex-row gap-8">
           <div className="bg-black border  p-4 rounded-md">
            <p className="text-lg text-white font-semibold flex items-center gap-2"><DollarSign size={24} />Total Revenue</p>
            <p className="text-3xl md:text-4xl text-orange-500 font-semibold">
              {summary ? `KES ${summary.totalRevenue?.toLocaleString() || '0'}` : 'Loading...'}
            </p>
           </div>
           
           <div className="bg-black border  p-4 rounded-md">
            <p className="text-lg text-white font-semibold flex items-center gap-2"><Package size={24} />Total Items Sold</p>
            <p className="text-3xl md:text-4xl text-orange-500 font-semibold">
              {summary ? summary.totalItems || '0' : 'Loading...'}
            </p>
           </div>

           <div className="bg-black border  p-4 rounded-md">
            <p className="text-lg text-white font-semibold">Total Orders</p>
            <p className="text-3xl md:text-4xl text-orange-500 font-semibold">
              {summary ? summary.totalOrders || '0' : 'Loading...'}
            </p>
           </div>
          </div>

          {/* Purchases/Orders Section */}
          <div className="mt-8 p-4">
            <h3 className="text-xl font-semibold flex items-center gap-2">
                <Package className="text-orange-500" />
                Your Purchases
            </h3>
            
            {loading ? (
                <p className="mt-4 text-gray-600">Loading purchases...</p>
            ) : orders.length === 0 ? (
                <p className="mt-4 text-lg font-semibold text-gray-600">No purchases yet.</p>
            ) : (
                <div className="mt-4 overflow-x-auto">
                    <table className="w-full border-collapse bg-white rounded-lg overflow-hidden">
                        <thead>
                            <tr className="bg-gray-200">
                                <th className="border p-2 text-left text-sm font-semibold">Transaction ID</th>
                                <th className="border p-2 text-left text-sm font-semibold">Product Name</th>
                                <th className="border p-2 text-left text-sm font-semibold">Buyer</th>
                                <th className="border p-2 text-left text-sm font-semibold">Quantity</th>
                                <th className="border p-2 text-left text-sm font-semibold">Amount</th>
                                <th className="border p-2 text-left text-sm font-semibold">Type</th>
                                <th className="border p-2 text-left text-sm font-semibold">Status</th>
                                <th className="border p-2 text-left text-sm font-semibold">Date</th>
                            </tr>
                        </thead>
                        <tbody>
                            {orders.map((order, idx) => (
                                <tr key={`${order._id}-${order.product?.productId || idx}`} className="border-b hover:bg-gray-50">
                                    <td className="border p-2 text-xs font-mono">{order.transactionId?.slice(-8) || order._id?.slice(-8)}</td>
                                    <td className="border p-2 text-sm">
                                        <div className="flex items-center gap-2">
                                            {order.product?.image && (
                                                <img src={order.product.image[0]} alt="product" className="w-8 h-8 rounded object-cover" />
                                            )}
                                            <span>{order.product?.productName || 'N/A'}</span>
                                        </div>
                                    </td>
                                    <td className="border p-2 text-sm">
                                        <div>
                                            <p className="font-semibold">{order.buyerInfo?.fullName}</p>
                                            <p className="text-xs text-gray-600">{order.buyerInfo?.email}</p>
                                        </div>
                                    </td>
                                    <td className="border p-2 text-sm text-center">{order.product?.quantity || 1}</td>
                                    <td className="border p-2 text-sm font-semibold text-orange-500">
                                        {order.amount ? `KES ${order.amount.toLocaleString()}` : 'N/A'}
                                    </td>
                                    <td className="border p-2 text-xs">
                                        <span className={`px-2 py-1 rounded font-semibold ${
                                            order.product?.productType && order.product.productType !== 'physical'
                                                ? 'bg-blue-100 text-blue-600' 
                                                : 'bg-gray-100 text-gray-600'
                                        }`}>
                                            {order.product?.productType || 'physical'}
                                        </span>
                                    </td>
                                    <td className="border p-2">
                                        <span className={`px-2 py-1 text-xs rounded font-semibold ${
                                            order.paymentStatus === 'completed'
                                                ? 'bg-green-100 text-green-600' 
                                                : order.paymentStatus === 'pending'
                                                ? 'bg-yellow-100 text-yellow-600'
                                                : 'bg-red-100 text-red-600'
                                        }`}>
                                            {order.paymentStatus}
                                        </span>
                                    </td>
                                    <td className="border p-2 text-xs text-gray-600">
                                        {formatDate(order.createdAt || order.purchaseDate)}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
          </div>
              
        </div>
        
        
        </>
    )
}
export default Dashbord
