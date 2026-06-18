const { Settings } = require('../../models');

exports.getSettings = async (req, res) => {
    try {
        let settings = await Settings.findOne({
            where: { companyId: req.user.companyId }
        });

        if (!settings) {
            // Lazy create default settings
            settings = await Settings.create({
                companyId: req.user.companyId
            });
        }

        res.json(settings);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
};

exports.updateSettings = async (req, res) => {
    try {
        const { currency, companyLogo, theme } = req.body;

        let settings = await Settings.findOne({
            where: { companyId: req.user.companyId }
        });

        if (!settings) {
            settings = await Settings.create({
                companyId: req.user.companyId,
                currency,
                companyLogo,
                theme
            });
        } else {
            if (currency) settings.currency = currency;
            if (companyLogo) settings.companyLogo = companyLogo;
            if (theme) settings.theme = theme;
            await settings.save();
        }

        res.json(settings);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
};
